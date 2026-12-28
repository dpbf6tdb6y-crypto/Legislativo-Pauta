// Relatório de auditoria interna da Gestão $$$ (sucessor do botão "Auditoria interna" do painel):
// roda TODAS as regras (aprovadas ou não), junta os apontamentos e os pontos cobrados das secretarias,
// e GUARDA o resultado. O que foi gravado não muda: o SHA-256 do conteúdo prova o que o relatório mostrava.
import crypto from 'crypto';
import { prismaSistema, type DbPrefeitura } from '../db';
import { lerProblemas } from '@/lib/compliance/problemas';
import { REGRAS, versaoDa } from '../regras/motor';
import { FONTES_NOVAS } from '../contratos/dados';
import { frescorFontes } from '../coleta/frescor';
import { resumoPontos } from './regras';

export type Situacao = 'critico' | 'atencao' | 'ordem' | 'sem_dado';

export interface ItemRelatorio {
  codigo: string;
  titulo: string;
  baseLegal: string;
  estadoRegra: string; // proposta | aprovada | desligada
  situacao: Situacao;
  achados: { resumo: string; valor: string }[];
  totalAchados: number;
  recomendacao: string;
  observacao: string;
  versao?: number; // ausente nos relatórios antigos
}

export interface ApontamentoRelatorio {
  id: number; regra: string; versao: number; gravidade: string; confianca: string; resumo: string; baseLegal: string; evidencias: { rotulo: string; valor: string; fonte: string }[];
  limitacoes: string; identificadoEm: string; dadosDe: string | null; status: string; fase: string; responsavel: string; prazo: string; providencias: { data: string; quem: string; texto: string }[];
}

export interface ConteudoRelatorio {
  versao: 1;
  geradoEm: string;
  geradoPor: string;
  itens: ItemRelatorio[];
  apontamentos: { paraAnalise: number; procedentes: number; improcedentes: number };
  secretarias: { abertos: number; atrasados: number; venceEmBreve: number; respondidos: number; resolvidos: number };
  fontes: { nome: string; baixadoEm: string | null }[];
  limitacoes: string[];
  // inteligência de contratos (ausente nos relatórios antigos)
  municipio?: string;
  contratosAnalisados?: { total: number; vigentes: number; comVinculoConfirmado: number };
  periodo?: { de: string | null; ate: string | null };
  listaApontamentos?: ApontamentoRelatorio[];
}

// recomendação de cada ponto de controle (as do painel, onde existiam)
const RECOMENDACAO: Record<string, string> = {
  O3: 'Conferir com a Contabilidade a sequência empenho → liquidação → pagamento dos empenhos apontados.',
  C2a: 'Verificar se houve prorrogação (aditivo) não publicada ou pagamento sem cobertura contratual.',
  C2b: 'Priorizar prorrogações ou novos processos dos contratos com vencimento próximo, evitando contratação sem cobertura.',
  C4: 'Conferir aditivos de valor e o saldo do contrato antes de novos empenhos.',
  F1: 'Acompanhar mensalmente a despesa com pessoal; antes de nomeações, reajustes ou horas extras, simular o efeito sobre o limite.',
  C1: 'Conferir a publicação dos contratos (condição de eficácia).',
  F3: 'Acompanhar a dívida consolidada; acima do limite, aplicar as restrições do art. 31 da LRF.',
  F4: 'Programar a aplicação do saldo até dezembro para atingir os mínimos de Educação, FUNDEB e Saúde.',
  E1: 'Acompanhar o ritmo de empenho contra o calendário e a arrecadação, para não comprometer o fim do exercício.',
  E2: 'Conferir se os créditos adicionais têm lei ou decreto e fonte de recurso indicada.',
  E3: 'Verificar o fluxo de caixa e quanto da despesa foi coberto por saldo de exercícios anteriores; se persistir, avaliar a limitação de empenho (LRF art. 9º).',
  E4: 'Pedir à Contabilidade a cobertura do empenhado (previsão de receita, superávit financeiro, créditos adicionais); se não houver, avaliar a limitação de empenho (LRF art. 9º).',
  P2: 'Pedir a Recursos Humanos a causa da variação da folha (13º, férias, abonos, nomeações ou exonerações) e conferir o efeito sobre o limite de pessoal.',
  R1: 'Rever a previsão de receita e avaliar a limitação de empenho (LRF art. 9º).',
  T1: 'Avaliar a substituição gradual da contratação temporária por provimento efetivo, observados os limites de pessoal.',
  P1: 'Cobrar da Contabilidade a publicação do RREO no prazo legal.',
  A29: 'Controlar o duodécimo contra o teto do art. 29-A; repasse acima do teto é crime de responsabilidade.',
  O1: 'Conferir com a Contabilidade se há crédito adicional em andamento para o órgão que empenhou acima da dotação atualizada; sem ele, evitar novos empenhos.',
  E5: 'Pedir a relação dos decretos que suplementaram o órgão e a fonte de cobertura de cada um.',
  E6: 'Pedir à Contabilidade a relação dos decretos de crédito adicional do ano, com o valor e a fonte de cobertura de cada um (superávit financeiro, excesso de arrecadação, anulação ou operação de crédito).',
  F2: 'Perguntar à Contabilidade se é preciso limitar empenhos ou revisar a meta de resultado primário da LDO (LRF art. 9º).',
  C5: 'Verificar se os empenhos do mesmo credor tratam de objetos diferentes ou de ata de registro de preços; se for o mesmo objeto, avaliar licitação ou contrato.',
  IC01: 'Conferir aditivos, reajustes e apostilamentos do contrato e a soma dos pagamentos vinculados.',
  IC02: 'Conferir a ordem bancária e o documento fiscal dos dois pagamentos antes de qualquer conclusão.',
  IC03: 'Conferir os termos aditivos e separar acréscimo, supressão, reajuste e revisão, com o parecer jurídico de cada um.',
  IC04: 'Rever a justificativa de cada termo e o planejamento da contratação.',
  IC05: 'Decidir com o gestor do contrato entre prorrogar, substituir ou encerrar, e conferir a necessidade do saldo.',
  IC06: 'Conferir se o contrato foi divulgado no PNCP e em que data; providenciar a publicação se faltar.',
  IC07: 'Conferir a data de divulgação dos termos aditivos no PNCP.',
  IC08: 'Comparar quantidades, locais e unidades atendidas dos dois contratos com os gestores.',
  IC09: 'Conferir o inciso da dispensa, a unidade gestora e o planejamento anual das compras do mesmo ramo.',
  IC10: 'Conferir no processo qual das fontes está certa e corrigir a outra.',
  IC11: 'Pedir ao jurídico o alcance da sanção e conferir a consulta feita antes da contratação ou prorrogação.',
  IC12: 'Localizar o contrato citado e conferir número, CNPJ e publicação.',
  IC13: 'Conferir a natureza do objeto e o fundamento da duração do contrato.',
  IC14: 'Localizar o documento no processo e publicar o que faltar.',
  IC15: 'Comparar especificação, quantidade, data e condições de entrega dos itens.',
  IC16: 'Localizar o termo ou a correção que explica a mudança do valor.',
  RP1: 'Pedir a lista dos restos a pagar não processados cancelados e conferir o efeito sobre saúde e educação.',
};

// mesma régua do painel: o que é descumprimento/risco imediato é crítico; o resto é atenção
const CRITICOS = new Set(['F1', 'F3', 'F4', 'A29', 'O3']);
// as regras de contratos trazem a própria gravidade; achado de confiança baixa fica em atenção

export async function montarRelatorio(db: DbPrefeitura, geradoPor: string, agora = new Date(), prefeituraId?: string): Promise<ConteudoRelatorio> {
  const regras = await db.regra.findMany();
  const itens: ItemRelatorio[] = [];
  for (const def of REGRAS) {
    const reg = regras.find((r) => r.codigo === def.codigo);
    const params = { ...def.parametrosPadrao, ...JSON.parse(reg?.parametros ?? '{}') };
    const falta = def.exigeParametro?.filter((k) => params[k] === null || params[k] === undefined) ?? [];
    let achados: Awaited<ReturnType<typeof def.avaliar>> = [];
    let observacao = '';
    if (falta.length) observacao = `Sem avaliação: falta definir ${falta.join(', ')} (tela Regras).`;
    else {
      try {
        const semDado = await def.semDados?.(db);
        if (semDado) observacao = `Sem avaliação: ${semDado}.`;
        else achados = await def.avaliar(db, params);
      }
      catch (e: any) { observacao = `Não avaliada: ${String(e?.message ?? e).slice(0, 200)}`; }
    }
    const situacao: Situacao = falta.length || observacao ? 'sem_dado' : !achados.length ? 'ordem' : CRITICOS.has(def.codigo) || achados.some((a) => (a.gravidade ?? def.gravidade) === 'grave' && a.confianca !== 'baixa') ? 'critico' : 'atencao';
    itens.push({
      codigo: def.codigo, titulo: def.titulo, baseLegal: def.baseLegal, estadoRegra: reg?.estado ?? 'proposta', situacao,
      achados: achados.slice(0, 20).map((a) => ({ resumo: a.resumo, valor: a.valorEncontrado })),
      totalAchados: achados.length, recomendacao: RECOMENDACAO[def.codigo] ?? 'Acompanhar.', observacao, versao: versaoDa(def),
    });
  }
  const ap = await db.apontamento.groupBy({ by: ['status'], _count: { _all: true } });
  const n = (st: string) => ap.find((a) => a.status === st)?._count._all ?? 0;
  const pontos = await db.pontoAuditoria.findMany({ select: { status: true, prazo: true } });
  const fontes = await frescorFontes(db);
  const novas = await db.fonteColeta.findMany();
  const [total, vigentes, ligados, faixa, aps] = await Promise.all([
    db.contrato.count(), db.contrato.count({ where: { situacao: { contains: 'vigente', mode: 'insensitive' } } }),
    db.ligacaoContratoEmpenho.findMany({ where: { certeza: 'alta' }, distinct: ['contratoId'], select: { contratoId: true } }),
    db.empenho.aggregate({ _min: { data: true }, _max: { data: true } }), db.apontamento.findMany({ orderBy: { id: 'asc' } }),
  ]);
  // o andamento é só lido: gerar relatório não muda o fluxo de nenhum apontamento
  const problemas = new Map((await lerProblemas(db, aps.map((a) => `apontamento:${a.id}`))).map((p) => [p.chave, p]));
  const pref = prefeituraId ? await prismaSistema.prefeitura.findUnique({ where: { id: prefeituraId } }) : null;
  return {
    versao: 1, geradoEm: agora.toISOString(), geradoPor, itens,
    apontamentos: { paraAnalise: n('para_analise'), procedentes: n('procedente'), improcedentes: n('improcedente') },
    secretarias: resumoPontos(pontos, agora),
    fontes: [
      ...fontes.map((f) => ({ nome: f.nome, baixadoEm: f.baixadoEm ? f.baixadoEm.toISOString() : null })),
      ...Object.entries(FONTES_NOVAS).map(([k, nome]) => ({ nome, baixadoEm: novas.find((f) => f.fonte === k)?.ultimoSucesso?.toISOString() ?? null })),
    ],
    ...(pref ? { municipio: `${pref.nome}/${pref.uf}` } : {}),
    contratosAnalisados: { total, vigentes, comVinculoConfirmado: ligados.length },
    periodo: { de: faixa._min.data?.toISOString() ?? null, ate: faixa._max.data?.toISOString() ?? null },
    listaApontamentos: aps.map((a) => {
      const p = problemas.get(`apontamento:${a.id}`);
      return {
        id: a.id, regra: a.regraCodigo, versao: a.regraVersao, gravidade: a.gravidade, confianca: a.confianca, resumo: a.resumo, baseLegal: regras.find((r) => r.codigo === a.regraCodigo)?.baseLegal ?? '',
        evidencias: JSON.parse(a.evidencias), limitacoes: a.limitacoes, identificadoEm: a.criadoEm.toISOString(), dadosDe: a.dadosDe?.toISOString() ?? null, status: a.status,
        fase: p?.estado.fase ?? 'levantado', responsavel: p?.estado.responsavel ?? '', prazo: p?.estado.prazo ?? '',
        providencias: (p?.historico ?? []).map((h) => ({ data: h.data, quem: h.quem, texto: h.texto })),
      };
    }),
    limitacoes: [
      'O portal não informa a fonte (destinação) de recurso da despesa: a aplicação das receitas vinculantes não pode ser confirmada.',
      'A ligação contrato ↔ empenho é deduzida (o portal não a publica); a certeza aparece em cada contrato.',
      'Os limites de Pessoal, Educação, Saúde e Dívida seguem o RGF/RREO oficiais do SICONFI (posição do último período publicado).',
      'Regras ainda "propostas" aparecem no relatório, mas só geram apontamento depois de aprovadas por uma pessoa.',
      'As regras IC01 a IC16 mostram indícios para conferência humana. Documento não localizado nas fontes públicas pode existir no processo administrativo, e a falta de apontamento não garante regularidade.',
      'Este relatório não substitui a auditoria do controle interno, o parecer do Tribunal de Contas nem o RREO/RGF oficiais.',
    ],
  };
}

export const hashConteudo = (json: string) => crypto.createHash('sha256').update(json).digest('hex');

/** Gera e GUARDA o relatório. Devolve o registro gravado. */
export async function gerarRelatorio(db: DbPrefeitura, prefeituraId: string, geradoPor: string, agora = new Date()) {
  const c = await montarRelatorio(db, geradoPor, agora, prefeituraId);
  const json = JSON.stringify(c);
  return db.relatorioAuditoria.create({
    data: {
      prefeituraId, geradoPor, geradoEm: agora, conteudo: json, sha256: hashConteudo(json),
      criticos: c.itens.filter((i) => i.situacao === 'critico').length,
      atencao: c.itens.filter((i) => i.situacao === 'atencao').length,
    },
  });
}

/** Lê um relatório guardado e confere se o conteúdo ainda bate com o SHA-256 gravado. */
export function lerRelatorio(r: { conteudo: string; sha256: string }) {
  return { conteudo: JSON.parse(r.conteudo) as ConteudoRelatorio, integro: hashConteudo(r.conteudo) === r.sha256 };
}
