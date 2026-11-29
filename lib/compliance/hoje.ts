// CAMADA DE DADOS da tela "Hoje". A tela só conversa com este arquivo.
// Hoje a origem é o Portal da Transparência e os relatórios oficiais (RREO/RGF, SICONFI).
// Para trocar pelo ERP, troca-se o que é lido aqui; os tipos devolvidos e a tela continuam iguais.
import * as React from 'react';
import type { DbPrefeitura } from '@/lib/financas/db';
import { brl, brlCurto, centavos, pctBp } from '@/lib/financas/dinheiro';
import {
  coberturaCreditos, confiancaDados, confiancaRREO, equilibrioLOA, pagoContraReceita, resumoRREO, rgfEsperado, rreoEsperado,
} from '@/lib/financas/painel/fiscal';
import { carregarDivida, carregarExecucao, carregarPessoal, carregarReceita, carregarRPPagos } from '@/lib/financas/painel/carregar';
import { carregarPainel } from '@/lib/financas/painel/compliance';
import { vigentesVencendo } from '@/lib/financas/painel/contratos';
import { dataCurta, frescorFontes, idadeDias, STATUS_TERMINADA } from '@/lib/financas/coleta/frescor';
import { selosDaExecucao } from '@/lib/financas/coleta/selos';
import { orgaosExecutivo, visaoGeral } from '@/lib/financas/auditoria/dados';
import { situacaoPrazo, sugerirOrgao } from '@/lib/financas/auditoria/regras';
import { REGRAS } from '@/lib/financas/regras/motor';
import {
  assinaturaCaixa, CODIGO_ENCAMINHADO, estadoCamara, estadoCreditos, estadoDivida, estadoMinimo, estadoPessoal, estadoPrimario,
  montarParametros, type Parametros, type Sinal,
} from './faixas';
import { ASSUNTOS, chaveSecretaria, LISTA_ASSUNTOS, PERFIS_GABINETE, REGRA_DO_ASSUNTO, type Assunto } from './assuntos';
import { dinheiroParado, fraseResumo, linguagemSimples, montarAgenda, ordenarPorSinal, type ItemAgenda } from './calculos';

// cache por pedido do Next; fora dele (testes, scripts) a função roda direto
const cache = ((React as { cache?: <F>(f: F) => F }).cache ?? (<F,>(f: F) => f)) as <F>(f: F) => F;

const Z = BigInt(0);
const data = (d: Date) => d.toLocaleDateString('pt-BR');
const dataUTC = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const mi = (v: bigint) => brlCurto(v < Z ? -v : v);
const pontos = (v: bigint) => `${(Math.abs(Number(v)) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ponto(s)`;
const pctTexto = (v: number) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

export async function getParametros(db: DbPrefeitura) {
  const gravados = await db.parametroCompliance.findMany();
  const secretarias: Partial<Record<Assunto, string>> = {};
  for (const a of LISTA_ASSUNTOS) {
    const v = gravados.find((g) => g.chave === chaveSecretaria(a))?.valor;
    if (v) secretarias[a] = v;
  }
  return { parametros: montarParametros(gravados), secretarias };
}

/** Leituras compartilhadas pelas funções da tela: feitas uma vez por pedido. */
const base = cache(async (db: DbPrefeitura, hoje: Date) => {
  const [{ parametros, secretarias }, exe, rec, pessoal, divida, indRREO, fontes, ultimas] = await Promise.all([
    getParametros(db),
    carregarExecucao(db, hoje),
    carregarReceita(db, hoje),
    carregarPessoal(db),
    carregarDivida(db),
    db.indicadorFiscal.findMany({ where: { relatorio: 'RREO' } }),
    frescorFontes(db),
    db.coleta.findMany({ orderBy: { id: 'desc' }, take: 5 }),
  ]);
  const rreo = resumoRREO(indRREO);
  const anoRef = exe?.ano ?? hoje.getFullYear();
  const [painel, orgaos, selos] = await Promise.all([
    carregarPainel(db, anoRef, undefined, hoje),
    orgaosExecutivo(db, hoje),
    selosDaExecucao(db, anoRef),
  ]);
  const baixado = (chave: string) => fontes.find((f) => f.chave === chave)?.baixadoEm ?? null;
  const portalEm = baixado('despesa');
  return { parametros, secretarias, exe, rec, pessoal, divida, rreo, indRREO, fontes, ultimas, painel, orgaos: orgaos.orgaos, selos, portalEm };
});
type Base = Awaited<ReturnType<typeof base>>;

// ---------------------------------------------------------------- confiança dos dados

export interface ConfiancaHoje {
  confiavel: boolean;
  dadosDe: string;      // "27/11 02:31" ou "sem coleta"
  explicacao: string;   // uma frase, sem termos técnicos
  portalAte: string;
  relatoriosAte: string;
}

export async function getConfiancaDados(db: DbPrefeitura, hoje: Date): Promise<ConfiancaHoje> {
  const b = await base(db, hoje);
  const problemas: string[] = [];
  const diarias = b.fontes.filter((f) => f.diaria);
  if (!b.portalEm) problemas.push('ainda não há despesa do portal no sistema');
  const velhas = diarias.filter((f) => f.baixadoEm && idadeDias(f.baixadoEm, hoje) > 1.5);
  if (velhas.length) {
    const antiga = velhas.reduce((m, f) => (f.baixadoEm! < m ? f.baixadoEm! : m), velhas[0].baixadoEm!);
    problemas.push(`sem atualização desde ${data(antiga)}: ${velhas.map((f) => f.nome.toLowerCase()).join(', ')}`);
  }
  const nunca = diarias.filter((f) => !f.baixadoEm && f.chave !== 'despesa');
  if (nunca.length) problemas.push(`ainda não chegaram: ${nunca.map((f) => f.nome.toLowerCase()).join(', ')}`);
  const ultima = b.ultimas.find((c) => STATUS_TERMINADA.includes(c.status));
  if (ultima?.status === 'falha') problemas.push('a última atualização não terminou bem e os números são os da anterior');
  if (ultima?.status === 'divergencia' || b.selos.divergencias.length) problemas.push('há diferença entre o portal e o relatório oficial, a confirmar com a Contabilidade');
  const esperadoRREO = rreoEsperado(hoje);
  if (confiancaRREO(hoje, b.rreo).nivel !== 'ok') problemas.push(`o relatório do orçamento do ${esperadoRREO.bimestre}º bimestre de ${esperadoRREO.ano} (RREO) ainda não está no sistema`);
  const rgfOk = confiancaDados({ hoje, ultimaColeta: null, coletaRodando: null, rgf: b.pessoal ? { ano: b.pessoal.ano, quadrimestre: b.pessoal.quadrimestre } : null, folhaMeses: null, fontes: [], interrompidas: [] })
    .some((i) => i.titulo.startsWith('Limite de pessoal'));
  if (!rgfOk) problemas.push(`o relatório de gestão fiscal do ${rgfEsperado(hoje).quadrimestre}º quadrimestre (RGF) ainda não está no sistema`);

  const folhaIncompleta = confiancaDados({ hoje, ultimaColeta: null, coletaRodando: null, rgf: undefined, folhaMeses: await db.folhaMes.findMany(), fontes: [], interrompidas: [] })
    .some((i) => i.titulo === 'Folha do mês mais recente incompleta');
  if (folhaIncompleta) problemas.push('a folha de pagamento do mês mais recente ainda não está completa');

  const relatorios = [
    b.rreo ? `${data(b.rreo.posicao)} (orçamento, RREO)` : '',
    b.pessoal ? `${data(new Date(b.pessoal.ano, 4 * b.pessoal.quadrimestre, 0))} (gestão fiscal, RGF)` : '',
  ].filter(Boolean).join(' e ');
  return {
    confiavel: problemas.length === 0,
    dadosDe: b.portalEm ? dataCurta(b.portalEm) : 'sem coleta',
    explicacao: problemas.length ? `Atenção ao ler: ${problemas.join('; ')}.` : 'Os dados do portal são os do dia e os relatórios oficiais esperados já estão no sistema.',
    portalAte: b.portalEm ? data(b.portalEm) : 'sem dado',
    relatoriosAte: relatorios || 'sem relatório',
  };
}

// ---------------------------------------------------------------- termômetro

export interface CartaoTermometro {
  assunto: Assunto;
  nome: string;
  sigla: string;
  valor: string;
  regra: string;
  folga: string;
  fonte: string;
  sinal: Sinal;
  selo: string;
  href: string;
}

function montarTermometro(b: Base): CartaoTermometro[] {
  const p: Parametros = b.parametros;
  const cartoes: CartaoTermometro[] = [];
  const novo = (assunto: Assunto, x: Omit<CartaoTermometro, 'assunto' | 'nome' | 'sigla'>) =>
    cartoes.push({ assunto, nome: ASSUNTOS[assunto].nome, sigla: ASSUNTOS[assunto].sigla, ...x, href: `${x.href}?destaque=${assunto}#destaque` });
  const limites = '/dashboard/fazenda/limites';
  const { rreo } = b;
  const fonteRREO = rreo ? `Relatório oficial (RREO), ${rreo.bimestre}º bimestre de ${rreo.ano} · posição em ${data(rreo.posicao)}` : '';

  const pr = rreo?.primario;
  if (rreo && pr && pr.meta !== null && pr.apurado !== null) {
    const e = estadoPrimario(pr.meta, pr.apurado);
    novo('meta_fiscal', {
      valor: `${pr.apurado < Z ? '−' : ''}${mi(pr.apurado)}`,
      regra: `Meta do ano na lei de diretrizes: ${pr.meta < Z ? '−' : ''}${mi(pr.meta)}`,
      folga: pr.apurado >= pr.meta ? `${mi(pr.apurado - pr.meta)} acima da meta.` : `Faltam ${mi(pr.meta - pr.apurado)} para a meta.`,
      fonte: fonteRREO, sinal: e.sinal, selo: e.texto, href: limites,
    });
  }

  const eq = b.exe && b.rec && b.exe.ano === b.rec.ano ? equilibrioLOA(b.rec, b.exe.municipio) : null;
  if (eq && b.exe) {
    const saldoAnt = rreo && rreo.ano === b.exe.ano ? rreo.saldoExerciciosAnteriores : null;
    const c = coberturaCreditos(b.exe.ano, eq, saldoAnt);
    if (c.semExplicacao !== null) {
      const e = estadoCreditos(c.semExplicacao, p);
      novo('creditos', {
        valor: mi(c.semExplicacao),
        regra: `Todo crédito adicional precisa de recurso que o cubra. Tolerância do sistema: ${brl(centavos(String(p.creditosToleranciaReais)))}`,
        folga: e.sinal === 'grave'
          ? `O orçamento de despesa subiu ${mi(c.aumentoDespesa)}; ${mi(c.semExplicacao)} não aparecem cobertos nos números publicados.`
          : 'O aumento do orçamento aparece coberto nos números publicados.',
        fonte: `Portal da Transparência (${b.portalEm ? data(b.portalEm) : 'sem data'}) e RREO ${rreo!.bimestre}º bimestre de ${rreo!.ano}`,
        sinal: e.sinal, selo: e.texto, href: '/dashboard/fazenda/orcamento',
      });
    }
  }

  const MINIMOS = { mde: 'educacao', asps: 'saude', fundeb: 'fundeb' } as const;
  for (const chave of ['mde', 'asps', 'fundeb'] as const) {
    const m = rreo?.minimos.find((x) => x.chave === chave);
    if (!rreo || !m) continue;
    const e = estadoMinimo(m.pctBp, m.minimoBp, p);
    const folgaBp = m.pctBp - m.minimoBp;
    // folga em reais só quando a base de cálculo do relatório está disponível (hoje o coletor não a traz; o ERP trará)
    const baseTxt = b.indRREO.find((i) => i.ano === rreo.ano && i.periodo === rreo.bimestre && i.chave === `${chave}_base`)?.valor;
    const folgaReais = baseTxt !== undefined && m.valor !== null ? m.valor - (centavos(baseTxt) * m.minimoBp) / BigInt(10000) : null;
    const emPontos = folgaBp >= Z ? `${pontos(folgaBp)} acima do mínimo` : `${pontos(folgaBp)} abaixo do mínimo`;
    const emReais = folgaReais === null ? '' : folgaReais >= Z ? ` (${mi(folgaReais)} a mais que o mínimo)` : ` (faltam ${mi(folgaReais)})`;
    novo(MINIMOS[chave], {
      valor: pctBp(m.pctBp, 2),
      regra: `Mínimo de ${pctBp(m.minimoBp, 0)} no ano (${m.base})`,
      folga: `${emPontos}${emReais}.${rreo.bimestre < 6 ? ' O mínimo vale para o ano inteiro; este é o apurado até aqui.' : ''}`,
      fonte: fonteRREO, sinal: e.sinal, selo: e.texto, href: limites,
    });
  }

  const pes = b.pessoal;
  if (pes) {
    const e = estadoPessoal(pes.nivel);
    const [alerta, prudencial] = pes.limites;
    novo('pessoal', {
      valor: pctBp(pes.pctBp, 2),
      regra: `Alerta ${pctBp(alerta.pctBp, 2)} · prudencial ${pctBp(prudencial.pctBp, 2)} · máximo ${pctBp(pes.limites[2].pctBp, 2)} da receita líquida`,
      folga: pes.folgaMensalAteAlerta !== null
        ? `Cabem ${mi(pes.folgaMensalAteAlerta)} por mês antes do alerta, se a receita não cair.`
        : prudencial.margem >= Z ? `Passou do alerta. Faltam ${mi(prudencial.margem)} em 12 meses para o limite prudencial.` : `Passou do limite prudencial em ${mi(prudencial.margem)} (12 meses).`,
      fonte: `Relatório oficial (RGF), ${pes.quadrimestre}º quadrimestre de ${pes.ano} · posição em ${data(new Date(pes.ano, 4 * pes.quadrimestre, 0))}`,
      sinal: e.sinal, selo: e.texto, href: limites,
    });
  }

  const cam = b.painel.camara;
  if (cam.teto && cam.teto > Z) {
    const pct = (Number(cam.empenhado) / Number(cam.teto)) * 100;
    const projecao = cam.dotAtual > Z ? (Number(cam.dotAtual) / Number(cam.teto)) * 100 : null;
    const e = estadoCamara(pct, projecao, p);
    novo('camara', {
      valor: `${pctTexto(pct)} do teto`,
      regra: `Teto estimado do art. 29-A: ${mi(cam.teto)} (receita de ${cam.anoBase})`,
      folga: `${cam.teto >= cam.empenhado ? `Restam ${mi(cam.teto - cam.empenhado)} até o teto.` : `Acima do teto em ${mi(cam.empenhado - cam.teto)}.`}${projecao !== null ? ` Projeção do ano pela dotação da Câmara: ${pctTexto(projecao)} do teto.` : ''}`,
      fonte: `Estimativa do sistema: empenhado da Câmara no Portal (${b.portalEm ? data(b.portalEm) : 'sem data'}), a conferir com o jurídico`,
      sinal: e.sinal, selo: `${e.texto} · estimativa`, href: limites,
    });
  }

  const dv = b.divida;
  if (dv) {
    const e = estadoDivida(dv.pctBp, dv.limiteBp, p);
    const folga = dv.limiteBp - dv.pctBp;
    novo('divida', {
      valor: pctBp(dv.pctBp, 2),
      regra: `Limite de ${pctBp(dv.limiteBp, 0)} da receita líquida; atenção a partir de ${pctBp((dv.limiteBp * BigInt(Math.round(p.dividaAlertaPctDoLimite * 100))) / BigInt(10000), 0)}`,
      folga: folga >= Z ? `${pontos(folga)} abaixo do limite.${dv.valor !== null && dv.valor < Z ? ' A dívida líquida é negativa: há mais dinheiro disponível do que dívida.' : ''}` : `${pontos(folga)} acima do limite.`,
      fonte: `Relatório oficial (RGF), ${dv.quadrimestre}º quadrimestre de ${dv.ano} · posição em ${data(new Date(dv.ano, 4 * dv.quadrimestre, 0))}`,
      sinal: e.sinal, selo: e.texto, href: limites,
    });
  }
  return ordenarPorSinal(cartoes);
}

export async function getTermometro(db: DbPrefeitura, hoje: Date) {
  return montarTermometro(await base(db, hoje));
}

// ---------------------------------------------------------------- riscos

export interface CobrancaDoRisco { pontoId: number; status: string; prazo: Date | null; orgaoCod: string; orgaoNome: string; podeDesfazer: boolean }

export interface Risco {
  chave: string;            // identifica o risco nos botões e nas cobranças
  assunto: Assunto | null;  // null = apontamento de regra
  sinal: 'grave' | 'atencao';
  selo: string;
  base: string;
  titulo: string;
  naFrase: string;
  detalhe: string;
  tribunal: string;
  fazer: string;
  secretaria: { orgaoCod: string; orgaoNome: string } | null;
  href: string;
  cobranca: CobrancaDoRisco | null;
  levado: { por: string; em: Date; status: string } | null;
}

export interface RiscosHoje {
  /** o que ainda pede trabalho */
  riscos: Risco[];
  /** dados como resolvidos, mas que os números continuam mostrando: ficam no registro da auditoria */
  resolvidos: Risco[];
  regrasPendentes: number;
  temApontamentosDeRegra: boolean;
}

/** Regras que esperam o controlador: as que ainda não foram aprovadas nem recusadas. Usada na Hoje e no Painel. */
export function contarRegrasPendentes(gravadas: { codigo: string; estado: string }[]) {
  const decididas = new Set(gravadas.filter((r) => r.estado !== 'proposta').map((r) => r.codigo));
  return REGRAS.filter((r) => !decididas.has(r.codigo)).length;
}

export const getRiscos = cache(async (db: DbPrefeitura, hoje: Date): Promise<RiscosHoje> => {
  const b = await base(db, hoje);
  const ano = b.exe?.ano ?? hoje.getFullYear();
  const orgao = (cod: string | null | undefined) => {
    const o = b.orgaos.find((x) => x.orgaoCod === cod);
    return o ? { orgaoCod: o.orgaoCod, orgaoNome: o.orgaoNome } : null;
  };
  type Bruto = Omit<Risco, 'cobranca' | 'levado'>;
  const brutos: Bruto[] = [];
  const doAssunto = (assunto: Assunto, sinal: 'grave' | 'atencao', selo: string, detalhe: string, href: string): Bruto => {
    const t = ASSUNTOS[assunto];
    return { chave: `hoje:${assunto}:${ano}`, assunto, sinal, selo, base: t.base, titulo: t.titulo, naFrase: t.naFrase, detalhe, tribunal: t.tribunal, fazer: t.fazer, secretaria: orgao(b.secretarias[assunto]), href };
  };

  // (a) vermelhos e amarelos do termômetro
  for (const c of montarTermometro(b))
    if (c.sinal === 'grave' || c.sinal === 'atencao') brutos.push(doAssunto(c.assunto, c.sinal, c.selo, `${c.valor}. ${c.folga}`, c.href));

  // (b) pagou mais do que arrecadou, sem cobertura de caixa por fonte comprovada
  const pr = pagoContraReceita(b.exe, b.rec);
  if (pr && pr.diferenca > Z) {
    const comprovado = await db.comprovacaoCaixa.findFirst({ where: { assinatura: assinaturaCaixa(pr) } });
    if (!comprovado) {
      const rp = await carregarRPPagos(db, pr.ano);
      brutos.push(doAssunto('caixa', 'atencao', 'Atenção',
        `Receita líquida de ${mi(pr.receita)} e despesa paga de ${mi(pr.pago)} em ${pr.ano}: ${mi(pr.diferenca)} a mais.${rp > Z ? ` Fora desta conta, foram pagos ${mi(rp)} em contas de anos anteriores.` : ''} O sistema ainda não recebe o caixa por fonte.`,
        '/dashboard/fazenda/orcamento#caixa'));
    }
  }

  // (c) apontamentos "para análise" das regras aprovadas
  const regras = await db.regra.findMany({ select: { codigo: true, estado: true } });
  const aprovadas = new Set(regras.filter((r) => r.estado === 'aprovada').map((r) => r.codigo));
  const apont = (await db.apontamento.findMany({ where: { status: 'para_analise' }, orderBy: { id: 'desc' } }))
    .filter((a) => a.regraCodigo !== CODIGO_ENCAMINHADO && aprovadas.has(a.regraCodigo));
  const assuntosNaLista = new Set(brutos.map((r) => r.assunto));
  const porRegra = new Map<string, typeof apont>();
  for (const a of apont) {
    if (REGRA_DO_ASSUNTO[a.regraCodigo]?.some((x) => assuntosNaLista.has(x))) continue;
    porRegra.set(a.regraCodigo, [...(porRegra.get(a.regraCodigo) ?? []), a]);
  }
  const orgaoDoApontamento = async (a: { entidade: string; entidadeId: string }) => {
    let empId: number | undefined;
    if (a.entidade === 'empenho') empId = Number(a.entidadeId);
    if (a.entidade === 'contrato') empId = (await db.ligacaoContratoEmpenho.findFirst({ where: { contratoId: Number(a.entidadeId), certeza: 'alta' } }))?.empenhoId;
    if (!empId) return null;
    const e = await db.empenho.findFirst({ where: { id: empId }, select: { orgao: true } });
    return e ? orgao(sugerirOrgao(e.orgao, b.orgaos)) : null;
  };
  // regra com muitos casos vira um cartão só, para a lista continuar legível
  const MAX_SOLTOS = 3;
  for (const [codigo, lista] of porRegra) {
    const def = REGRAS.find((r) => r.codigo === codigo);
    const tituloRegra = linguagemSimples(def?.titulo ?? codigo);
    const comum = {
      assunto: null, sinal: 'atencao' as const, selo: 'Atenção · para análise', base: def?.baseLegal ?? '',
      tribunal: `${tituloRegra.toLowerCase()}, se a explicação não afastar o ponto.`,
      fazer: 'Explicar cada caso e juntar o documento que o comprova.',
    };
    if (lista.length <= MAX_SOLTOS) {
      for (const a of lista)
        brutos.push({
          ...comum, chave: `apontamento:${a.id}`, titulo: tituloRegra, naFrase: tituloRegra.toLowerCase(), detalhe: linguagemSimples(a.resumo),
          secretaria: await orgaoDoApontamento(a),
          href: a.entidade === 'contrato' ? `/dashboard/fazenda/contratos/${a.entidadeId}` : '/dashboard/fazenda/apontamentos',
        });
    } else {
      brutos.push({
        ...comum, chave: `hoje:regra:${codigo}:${ano}`, titulo: `${tituloRegra}: ${lista.length} casos para análise`,
        naFrase: tituloRegra.toLowerCase(), detalhe: `${lista.length} casos. O mais recente: ${linguagemSimples(lista[0].resumo)}`,
        secretaria: null, href: '/dashboard/fazenda/apontamentos',
      });
    }
  }

  // situação dos botões: cobrança já enviada e ponto já levado ao controlador
  const chaves = brutos.map((r) => r.chave);
  const [enviadas, levados, registrados] = await Promise.all([
    db.pontoAuditoria.findMany({ where: { origemRef: { in: chaves }, status: { not: 'cancelado' } }, include: { eventos: { select: { tipo: true } } }, orderBy: { id: 'desc' } }),
    db.apontamento.findMany({ where: { chaveUnica: { in: chaves.map(chaveEncaminhado) } } }),
    db.problemaCompliance.findMany({ where: { chave: { in: chaves } } }),
  ]);
  const faseDe = new Map(registrados.map((p) => [p.chave, p.fase]));
  const riscos: Risco[] = brutos.map((r) => {
    // cobrança já resolvida não segura o botão de um risco do termômetro nem de um assunto reaberto: dá para cobrar de novo
    const reaberto = faseDe.get(r.chave) === 'levantado';
    const pt = enviadas.find((x) => x.origemRef === r.chave && !((r.chave.startsWith('hoje:') || reaberto) && x.status === 'resolvido'));
    const lv = reaberto ? undefined : levados.find((x) => x.chaveUnica === chaveEncaminhado(r.chave));
    return {
      ...r,
      cobranca: pt ? { pontoId: pt.id, status: pt.status, prazo: pt.prazo, orgaoCod: pt.orgaoCod, orgaoNome: pt.orgaoNome, podeDesfazer: pt.status === 'aberto' && !pt.eventos.some((e) => e.tipo === 'resposta') } : null,
      levado: lv ? { por: lv.valorEncontrado, em: lv.criadoEm, status: lv.status } : null,
    };
  });
  return {
    riscos: ordenarPorSinal(riscos.filter((r) => faseDe.get(r.chave) !== 'resolvido')),
    resolvidos: ordenarPorSinal(riscos.filter((r) => faseDe.get(r.chave) === 'resolvido')),
    regrasPendentes: contarRegrasPendentes(regras),
    temApontamentosDeRegra: apont.length > 0,
  };
});

export const chaveEncaminhado = (chaveDoRisco: string) => `${CODIGO_ENCAMINHADO}:${chaveDoRisco}`;

/** Secretarias que podem receber uma cobrança. */
export async function getSecretarias(db: DbPrefeitura, hoje: Date) {
  return (await base(db, hoje)).orgaos.map((o) => ({ orgaoCod: o.orgaoCod, orgaoNome: o.orgaoNome }));
}

// ---------------------------------------------------------------- próximos 30 dias

export async function getPrazos30Dias(db: DbPrefeitura, hoje: Date): Promise<{ itens: ItemAgenda[]; quantidade: number }> {
  const b = await base(db, hoje);
  const [contratos, prazos] = await Promise.all([
    db.contrato.findMany({ where: { situacao: { startsWith: 'Contrato Vigente' } }, select: { situacao: true, fim: true, valorAtual: true } }),
    db.prazoTribunal.findMany({ orderBy: { data: 'asc' } }),
  ]);
  const cam = montarTermometro(b).find((c) => c.assunto === 'camara');
  const itens = montarAgenda({
    hoje,
    rreoColetado: b.rreo ? { ano: b.rreo.ano, bimestre: b.rreo.bimestre } : null,
    rgfColetado: b.pessoal ? { ano: b.pessoal.ano, quadrimestre: b.pessoal.quadrimestre } : null,
    camara: cam ? `Hoje: ${cam.valor} (estimativa).` : '',
    contratos: vigentesVencendo(contratos, hoje, 30).map((c) => ({ fim: c.fim!, valor: c.valorAtual })),
    prazosTribunal: prazos,
    formatarValor: brlCurto,
  });
  return { itens, quantidade: itens.filter((i) => i.dias !== null && i.dias <= 30).length };
}

// ---------------------------------------------------------------- dinheiro parado

export interface DinheiroParadoHoje {
  anoPct: string;
  anoBp: number;
  total: string;
  secretarias: { orgaoCod: string; nome: string; saldo: string; empenhadoPct: string; empenhadoBp: number }[];
  criterio: string;
}

export async function getDinheiroParado(db: DbPrefeitura, hoje: Date): Promise<DinheiroParadoHoje> {
  const [b, v] = await Promise.all([base(db, hoje), visaoGeral(db, hoje)]);
  const lista = dinheiroParado(v.linhas, v.tempoBp, b.parametros);
  return {
    anoPct: pctBp(v.tempoBp),
    anoBp: Number(v.tempoBp),
    total: brlCurto(lista.reduce((s, l) => s + l.saldo, Z)),
    secretarias: lista.map((l) => ({ orgaoCod: l.orgaoCod, nome: l.orgaoNome, saldo: brlCurto(l.saldo), empenhadoPct: pctBp(l.empenhadoBp), empenhadoBp: Number(l.empenhadoBp) })),
    criterio: `Aparecem as secretarias pelo menos ${b.parametros.paradoPontos} pontos atrás do calendário e com saldo a partir de ${brlCurto(centavos(String(b.parametros.paradoSaldoMinimoReais)))}.`,
  };
}

// ---------------------------------------------------------------- cobranças

export interface CobrancasHoje {
  itens: { pontoId: number; orgaoCod: string; responsavel: string; pedido: string; prazo: string; situacao: 'no prazo' | 'vencida' | 'respondida' }[];
  secretariasSemResponsavel: number;
}

export async function getCobrancas(db: DbPrefeitura, hoje: Date): Promise<CobrancasHoje> {
  const b = await base(db, hoje);
  const [pontosAbertos, responsaveis] = await Promise.all([
    db.pontoAuditoria.findMany({ where: { criadoPorPerfil: { in: PERFIS_GABINETE }, status: { in: ['aberto', 'respondido'] } }, orderBy: [{ prazo: 'asc' }, { id: 'asc' }] }),
    db.responsavelSecretaria.findMany(),
  ]);
  return {
    itens: pontosAbertos.map((p) => {
      const r = responsaveis.find((x) => x.orgaoCod === p.orgaoCod);
      return {
        pontoId: p.id, orgaoCod: p.orgaoCod,
        responsavel: r ? `${r.nome} · ${p.orgaoNome}` : `${p.orgaoNome} (sem responsável definido)`,
        pedido: p.titulo,
        prazo: p.prazo ? dataUTC(p.prazo) : 'sem prazo',
        situacao: p.status === 'respondido' ? 'respondida' : situacaoPrazo(p, hoje) === 'atrasado' ? 'vencida' : 'no prazo',
      };
    }),
    secretariasSemResponsavel: b.orgaos.filter((o) => !responsaveis.some((r) => r.orgaoCod === o.orgaoCod)).length,
  };
}

// ---------------------------------------------------------------- resumo do alto

export async function getResumo(db: DbPrefeitura, hoje: Date) {
  const [cartoes, { riscos, resolvidos }] = await Promise.all([getTermometro(db, hoje), getRiscos(db, hoje)]);
  const comFolga: Assunto[] = ['educacao', 'saude', 'fundeb', 'pessoal', 'camara', 'divida'];
  const nomes = (sinal: Sinal) => cartoes.filter((c) => c.sinal === sinal && comFolga.includes(c.assunto)).map((c) => ASSUNTOS[c.assunto].curto);
  const graves = riscos.filter((r) => r.sinal === 'grave');
  const atencao = riscos.length - graves.length;
  return {
    graves: graves.length,
    atencao,
    frase: fraseResumo({ resolvidos: resolvidos.length, graves: graves.map((r) => r.naFrase), atencao, folgados: nomes('folgado'), apertados: nomes('atencao'), temDados: cartoes.length > 0 }),
  };
}
