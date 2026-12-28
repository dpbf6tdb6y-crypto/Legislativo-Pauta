// Sinais que costumam ser vistos quando alguém é favorecido, e as áreas de maior risco (publicidade, obras, atas de outros órgãos, parcerias).
// Nenhum deles prova favorecimento: cada regra diz o que apareceu, por que chama atenção e o que pode explicar.
// Nascem "proposta", como todas: só geram apontamento depois de aprovadas pelo controlador.
import type { Achado, DefRegra, Evidencia } from '@/lib/financas/regras/motor';
import type { DbPrefeitura } from '@/lib/financas/db';
import { brl, pctBp } from '@/lib/financas/dinheiro';
import type { SocioC } from '@/lib/financas/conectores/receita';
import { CNPJ_MUNICIPIO } from './fontes';
import { anoInicial, anosComEmpenhos, emLotes, fonteLida, type ContratoCompleto } from './dados';
import { ehContratacaoDireta, ehDispensa, ehObra } from './legal';
import { base, data, doContrato, ev, LEI, nome, vezesDoPrazo } from './regras';
import { ehPublicaOuConcessionaria, normalizar } from './texto';

const DIA = 86400000, RECEITA = 'Cadastro do CNPJ (Receita Federal)', PNCP = 'PNCP';
const soma = <T,>(xs: T[], f: (x: T) => bigint) => xs.reduce((s, x) => s + f(x), 0n);
const ENTIDADE_DE_MUNICIPIOS = /FRENTE NACIONAL D|ASSOC\w* ?\.? ?(DOS |DE |MINEIRA DE )?MUNIC(IP| )|GRANBEL|CONFEDERACAO NACIONAL D\w+ MUNICIP|\bAMIG\b|CAIXA ESCOLAR|^ESCOLA (MUNICIPAL|ESTADUAL)|^FUNDO (DE|MUNICIPAL|ESTADUAL)/, SISTEMA_S = /^SERVICO (NACIONAL|SOCIAL|DE APOIO)/;
const linha = (c: ContratoCompleto): Evidencia => ev(`${c.numero}/${c.ano}, ${data(c.assinatura)}`, `${brl(c.valorAtual)} · ${c.modalidade || 'modalidade não informada'} · ${c.objeto.slice(0, 140)}`);
const empresa = (c: { fornecedorDoc: string }) => /^\d{14}$/.test(c.fornecedorDoc);
const processoDe = (c: ContratoCompleto) => c.processo || `contrato ${c.id}`;
const semEmpresas = async (db: DbPrefeitura) => ((await fonteLida(db, 'empresas')) ? null : 'o cadastro do CNPJ dos fornecedores ainda não foi lido');
const socioIgual = (s: SocioC) => (/^\*/.test(s.documento) ? `${normalizar(s.nome)}|${s.documento}` : ''); // só pessoa física, com nome e CPF mascarado iguais

/** Despesas com publicidade pelo histórico do empenho ou pelo contrato. */
export const falaDePublicidade = (t: string) => /\b(PUBLICIDADE|PUBLICITARI[AO]S?|PROPAGANDA|CAMPANHA INSTITUCIONAL|VEICULACAO)\b/.test(normalizar(t)) && !/\bPUBLICIDADE LEGAL\b/.test(normalizar(t));
export const citaAtaExterna = (t: string) => /\b(ADESAO (A|AS|DA|DE) (ATA|REGISTRO)|ADESAO ARP|CARONA|ATA DE OUTRO ORGAO)\b/.test(normalizar(t));
export const ehEmergencial = (t: string) => /\bEMERGENCI(A|AL|AIS)\b/.test(normalizar(t)) && !/\bVEICULOS? DE EMERGENCIA|URGENCIA E EMERGENCIA|LUZ DE EMERGENCIA\b/.test(normalizar(t));
export const dispensaEmergencial = (amparo: string) => /ART\w* 75 (INCISO )?VIII\b/.test(normalizar(amparo));
export const citaInstrumento = (t: string) => /\b(TERMO DE (COLABORACAO|FOMENTO|CONVENIO|PARCERIA|COOPERACAO)|TERMO (COLABORACAO|FOMENTO)|CONVENIO|ACORDO DE COOPERACAO|CONTRATO|PARCERIA|CHAMAMENTO|LEI (MUNICIPAL )?N?O? ?\d|RESOLUCAO|EMENDA|T ?[CF] (NO? )?\d+)\b/.test(normalizar(t));

/** O histórico do empenho diz que o serviço foi prestado antes do empenho ou sem cobertura contratual. */
export const pagoSemCobertura = (t: string) => {
  const n = normalizar(t);
  if (/\b(A POSTERIORI|POSTERIORI)\b|(NAO FOI SOLICITADO|SEM) EMPENHO PREVIO/.test(n)) return true;
  return /\bINDEM?NIZAC(AO|OES)\b/.test(n) && !/DESAPROPRIA|JUDICIAL|TRABALHISTA|RESCIS|SEGURO|COMODATO|SUBSIDIO|REPARACAO D/.test(n);
};

/** Maior distância, em pontos percentuais, entre o que já foi pago e o prazo já decorrido. */
export function adiantamento(c: { inicio: Date | null; fim: Date | null; valorAtual: bigint }, pags: { data: Date; valor: bigint }[]) {
  if (!c.inicio || !c.fim || c.valorAtual <= 0n || c.fim <= c.inicio) return null;
  let acumulado = 0n, pior: { data: Date; pagoBp: number; prazoBp: number; dif: number } | null = null;
  for (const p of [...pags].sort((a, b) => a.data.getTime() - b.data.getTime())) {
    acumulado += p.valor;
    const pagoBp = Number((acumulado * 10000n) / c.valorAtual), prazoBp = Math.min(10000, Math.max(0, Math.round(((p.data.getTime() - c.inicio.getTime()) / (c.fim.getTime() - c.inicio.getTime())) * 10000)));
    if (!pior || pagoBp - prazoBp > pior.dif) pior = { data: p.data, pagoBp, prazoBp, dif: pagoBp - prazoBp };
  }
  return pior;
}

export const REGRAS_FAVORECIMENTO: DefRegra[] = [
  {
    codigo: 'IC17', versao: 1, gravidade: 'atencao', titulo: 'Fornecedor concentra as contratações de uma categoria',
    baseLegal: 'Lei 14.133/2021, arts. 5º (impessoalidade e competitividade), 9º, I, e 11, II', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Soma o valor contratado por categoria no período. Aponta quem tem mais de P% do valor da categoria, com N ou mais contratos, quando há outros fornecedores no mesmo ramo.', condicoes: 'Categoria com pelo menos 5 fornecedores. A categoria sai do texto do objeto.', dadosNecessarios: 'Objeto, valor e fornecedor.', excecoes: 'Obra ou serviço de grande porte vencido em licitação; mercado com poucas empresas; concessionária e órgão público ficam de fora.',
    parametrosPadrao: { pct: 40, minimoContratos: 3 },
    async avaliar(db, p) {
      const g = new Map<string, ContratoCompleto[]>(), out: Achado[] = [];
      for (const c of await base(db)) if (empresa(c) && c.categoria !== 'Outros' && c.valorAtual > 0n && !c.pncp?.receita && !ehPublicaOuConcessionaria(c.fornecedorNome)) g.set(c.categoria, [...(g.get(c.categoria) ?? []), c]);
      for (const [cat, cs] of g) {
        const total = soma(cs, (c) => c.valorAtual), por = new Map<string, ContratoCompleto[]>();
        for (const c of cs) por.set(c.fornecedorDoc, [...(por.get(c.fornecedorDoc) ?? []), c]);
        if (por.size < 5) continue;
        for (const [doc, l] of por) {
          const v = soma(l, (c) => c.valorAtual), bp = (v * 10000n) / total;
          if (l.length < Number(p.minimoContratos ?? 3) || bp < BigInt(Math.round(Number(p.pct ?? 40) * 100))) continue;
          const diretas = l.filter((c) => ehContratacaoDireta(c.modalidade)), ord = [...l].sort((a, b) => (b.valorAtual > a.valorAtual ? 1 : -1));
          out.push({
            chaveUnica: `IC17:${normalizar(cat)}:${doc}`, entidade: 'contrato', entidadeId: String(ord[0].id), confianca: 'media',
            resumo: `${l[0].fornecedorNome} tem ${pctBp(bp)} do valor contratado em ${cat} (${l.length} contratos, ${brl(v)}, entre ${por.size} fornecedores)`, valorEncontrado: pctBp(bp),
            evidencias: [ev('Total da categoria', brl(total)), ev('Contratações diretas', `${diretas.length} de ${l.length}, ${brl(soma(diretas, (c) => c.valorAtual))}`), ...ord.slice(0, 15).map(linha)],
            limitacoes: 'Concentração não prova direcionamento. Conferir se houve disputa real: quantos participaram, quem foi desclassificado e se o edital restringiu a concorrência.',
          });
        }
      }
      return out;
    },
  },
  {
    codigo: 'IC18', versao: 1, gravidade: 'atencao', titulo: 'Contratações diretas repetidas com o mesmo fornecedor',
    baseLegal: 'Lei 14.133/2021, arts. 72 a 75; Lei 8.666/1993, arts. 24 a 26 (contratos antigos)', fonteJuridica: LEI, vigenteDesde: '1993-06-22',
    descricao: 'Conta os processos de dispensa e inexigibilidade do mesmo CNPJ. Aponta N ou mais processos dentro de M meses.', condicoes: 'Pessoa jurídica. Locação de imóvel, credenciamento, chamada pública, concessionária, órgão público e Sistema S (Senai, Sebrae) ficam de fora.', dadosNecessarios: 'Modalidade, processo e data de assinatura.', excecoes: 'Fornecedor exclusivo, artista consagrado, continuidade de sistema já implantado.',
    parametrosPadrao: { minimo: 3, meses: 24, valorMinimoReais: 50000 },
    async avaliar(db, p) {
      const por = new Map<string, ContratoCompleto[]>(), out: Achado[] = [], janela = Number(p.meses ?? 24) * 30.44 * DIA;
      for (const c of await base(db)) if (empresa(c) && c.assinatura && ehContratacaoDireta(c.modalidade) && !/CREDENCIAMENTO|CHAMADA/i.test(`${c.modalidade} ${c.objeto}`) && c.categoria !== 'Locação de imóvel' && !ehPublicaOuConcessionaria(c.fornecedorNome) && !SISTEMA_S.test(normalizar(c.fornecedorNome))) por.set(c.fornecedorDoc, [...(por.get(c.fornecedorDoc) ?? []), c]);
      for (const [doc, l] of por) {
        const ord = l.sort((a, b) => a.assinatura!.getTime() - b.assinatura!.getTime());
        let melhor: ContratoCompleto[] = [], processos = 0;
        for (let i = 0; i < ord.length; i++) {
          const g = ord.filter((c) => c.assinatura!.getTime() >= ord[i].assinatura!.getTime() && c.assinatura!.getTime() - ord[i].assinatura!.getTime() <= janela), n = new Set(g.map(processoDe)).size;
          if (n > processos) { melhor = g; processos = n; }
        }
        const v = soma(melhor, (c) => c.valorAtual);
        if (processos < Number(p.minimo ?? 3) || v < BigInt(Math.round(Number(p.valorMinimoReais ?? 0) * 100))) continue;
        out.push({
          chaveUnica: `IC18:${doc}`, entidade: 'contrato', entidadeId: String(melhor.at(-1)!.id), confianca: 'alta',
          resumo: `${melhor[0].fornecedorNome}: ${processos} contratações diretas entre ${data(melhor[0].assinatura)} e ${data(melhor.at(-1)!.assinatura)}, somando ${brl(v)}`, valorEncontrado: `${processos} processos, ${brl(v)}`,
          evidencias: [ev('Todo o período analisado', `${new Set(ord.map(processoDe)).size} contratações diretas, somando ${brl(soma(ord, (c) => c.valorAtual))}`), ...melhor.slice(0, 20).map(linha)], limitacoes: 'O portal não publica a justificativa da escolha nem as cotações. Conferir a razão da escolha e a pesquisa de preços em cada processo.',
        });
      }
      return out;
    },
  },
  {
    codigo: 'IC19', versao: 1, gravidade: 'atencao', titulo: 'Empresa aberta pouco antes de contratar',
    baseLegal: 'Lei 14.133/2021, arts. 62 a 69 (habilitação) e 5º', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Compara a data de abertura do CNPJ com a assinatura do primeiro contrato. Aponta quando a empresa tinha menos de N dias e o contrato passa do valor mínimo.', condicoes: 'Pessoa jurídica com cadastro lido.', dadosNecessarios: 'Data de abertura (Receita Federal) e data de assinatura.', excecoes: 'Consórcio e sociedade criada para executar o próprio contrato; filial nova de empresa antiga; mudança de tipo de empresa.',
    parametrosPadrao: { dias: 180, valorMinimoReais: 30000 }, semDados: semEmpresas,
    async avaliar(db, p) {
      const es = new Map((await db.empresaFornecedor.findMany({ where: { abertura: { not: null } } })).map((e) => [e.cnpj, e])), primeiro = new Map<string, ContratoCompleto>();
      for (const c of await base(db)) if (es.has(c.fornecedorDoc) && c.assinatura && (!primeiro.has(c.fornecedorDoc) || c.assinatura < primeiro.get(c.fornecedorDoc)!.assinatura!)) primeiro.set(c.fornecedorDoc, c);
      return [...primeiro.values()].flatMap((c) => {
        const e = es.get(c.fornecedorDoc)!, d = Math.round((c.assinatura!.getTime() - e.abertura!.getTime()) / DIA);
        if (d < 0 || d > Number(p.dias ?? 180) || c.valorAtual < BigInt(Math.round(Number(p.valorMinimoReais ?? 0) * 100)) || /CONSORCIO|\bSPE\b|PROPOSITO ESPECIFICO/.test(normalizar(`${c.fornecedorNome} ${e.nome}`)) || !e.cnpj.slice(8, 12).startsWith('0001')) return [];
        return [doContrato(c, 'IC19', {
          resumo: `${nome(c)}: empresa aberta em ${data(e.abertura)}, ${d} dias antes da assinatura (${brl(c.valorAtual)})`, valorEncontrado: `${d} dias`, confianca: 'alta',
          evidencias: [ev('Abertura do CNPJ', data(e.abertura), RECEITA), ev('Atividade principal', e.atividade, RECEITA), ev('Capital social', e.capital === null ? 'não informado' : brl(e.capital), RECEITA), linha(c)],
          limitacoes: 'Empresa nova pode contratar. Conferir a capacidade técnica apresentada e como foi escolhida.',
        })];
      });
    },
  },
  {
    codigo: 'IC20', versao: 1, gravidade: 'grave', titulo: 'Fornecedores diferentes com sócio em comum na mesma disputa ou no mesmo ramo',
    baseLegal: 'Lei 14.133/2021, arts. 5º, 14, V, e 155, X; Lei 12.529/2011, art. 36, § 3º, I, d', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Procura a mesma pessoa (nome e CPF mascarado iguais) no quadro de sócios de dois fornecedores contratados no mesmo processo, ou por contratação direta na mesma categoria com até N meses entre eles.', condicoes: 'Empresas com raiz de CNPJ diferente.', dadosNecessarios: 'Quadro de sócios atual e contratos.', excecoes: 'O quadro é o de hoje: a pessoa pode ter entrado depois. Credenciamento e chamada pública ficam de fora.',
    parametrosPadrao: { meses: 12 }, semDados: semEmpresas,
    async avaliar(db, p) {
      const deSocio = new Map<string, string[]>(), nomes = new Map<string, SocioC>();
      for (const e of await db.empresaFornecedor.findMany({ select: { cnpj: true, socios: true } })) for (const s of JSON.parse(e.socios) as SocioC[]) { const k = socioIgual(s); if (k) { nomes.set(k, s); deSocio.set(k, [...new Set([...(deSocio.get(k) ?? []), e.cnpj])]); } }
      const de = new Map<string, ContratoCompleto[]>(), out = new Map<string, Achado>(), janela = Number(p.meses ?? 12) * 30.44 * DIA;
      for (const c of await base(db)) if (c.assinatura && !/CREDENCIAMENTO|CHAMADA/i.test(`${c.modalidade} ${c.objeto}`)) de.set(c.fornecedorDoc, [...(de.get(c.fornecedorDoc) ?? []), c]);
      for (const [k, cnpjs] of deSocio) for (let i = 0; i < cnpjs.length; i++) for (let j = 0; j < i; j++) {
        if (cnpjs[i].slice(0, 8) === cnpjs[j].slice(0, 8)) continue;
        const pares = (de.get(cnpjs[i]) ?? []).flatMap((a) => (de.get(cnpjs[j]) ?? []).map((b) => ({ a, b, mesmoProcesso: !!a.processo && !/^0*\/?0*$/.test(a.processo) && a.processo === b.processo })))
          .filter(({ a, b, mesmoProcesso }) => mesmoProcesso || (ehContratacaoDireta(a.modalidade) && ehContratacaoDireta(b.modalidade) && a.categoria === b.categoria && a.categoria !== 'Outros' && Math.abs(a.assinatura!.getTime() - b.assinatura!.getTime()) <= janela));
        if (!pares.length) continue;
        const { a, b, mesmoProcesso } = pares.find((x) => x.mesmoProcesso) ?? pares[0], s = nomes.get(k)!, chave = [cnpjs[i], cnpjs[j]].sort().join(':');
        if (!out.has(chave)) out.set(chave, {
          chaveUnica: `IC20:${chave}`, entidade: 'contrato', entidadeId: String(a.id), confianca: mesmoProcesso ? 'media' : 'baixa', gravidade: mesmoProcesso ? undefined : 'atencao',
          resumo: `${a.fornecedorNome} e ${b.fornecedorNome} têm sócio em comum e foram contratadas ${mesmoProcesso ? `no mesmo processo (${a.processo})` : `diretamente para ${a.categoria} em datas próximas`}`, valorEncontrado: mesmoProcesso ? 'mesmo processo' : 'mesmo ramo',
          evidencias: [ev('Sócio em comum', `${s.nome} (${s.documento}), entrou em ${data(s.entrada ? new Date(s.entrada) : null)}`, RECEITA), linha(a), linha(b)],
          limitacoes: 'O quadro de sócios é o atual, não o da época. Sócio em comum não é proibido por si só: conferir se as duas empresas disputaram ou cotaram uma contra a outra.',
        });
      }
      return [...out.values()];
    },
  },
  {
    codigo: 'IC21', versao: 1, gravidade: 'grave', titulo: 'Obra com pagamento muito à frente do prazo: conferir as medições',
    baseLegal: 'Lei 14.133/2021, arts. 92, VI, 140, I, e 145; Lei 4.320/1964, arts. 62 e 63', fonteJuridica: LEI, vigenteDesde: '1964-03-17',
    descricao: 'Em obras e serviços de engenharia, compara a parte já paga do valor atualizado com a parte já passada do prazo, na data de cada pagamento. Aponta quando o pago está N pontos ou mais à frente.', condicoes: 'Obra com vínculo confirmado e vigência informada.', dadosNecessarios: 'Pagamentos, vigência e valor atualizado.', excecoes: 'Obra com prazo folgado ou concluída antes do fim; materiais pagos na entrega, quando previsto no edital.',
    parametrosPadrao: { pontos: 40, pagoMinimoPct: 40 },
    async avaliar(db, p) {
      return (await base(db)).filter(ehObra).flatMap((c) => {
        const pags = c.empenhos.filter((e) => e.certeza === 'alta').flatMap((e) => e.pagamentos), a = adiantamento(c, pags);
        if (!a || a.dif < Number(p.pontos ?? 40) * 100 || a.pagoBp < Number(p.pagoMinimoPct ?? 40) * 100) return [];
        return [doContrato(c, 'IC21', {
          resumo: `${nome(c)}: em ${data(a.data)} já estavam pagos ${pctBp(BigInt(a.pagoBp))} do valor, com ${pctBp(BigInt(a.prazoBp))} do prazo decorrido`, valorEncontrado: `${pctBp(BigInt(a.dif))} à frente`, confianca: 'baixa', gravidade: vezesDoPrazo(c) > 1 ? 'atencao' : undefined, // contrato renovado: o portal nem sempre soma o valor dos períodos
          evidencias: [ev('Objeto', c.objeto.slice(0, 300)), ev('Vigência', `${data(c.inicio)} a ${data(c.fim)}`), ev('Valor atualizado', brl(c.valorAtual)), ev('Pagamentos somados', `${pags.length}, ${brl(soma(pags, (x) => x.valor))}`)],
          limitacoes: 'O portal não publica os boletins de medição. O caso se resolve comparando cada pagamento com a medição assinada pelo fiscal.',
        })];
      });
    },
  },
  {
    codigo: 'IC22', versao: 1, gravidade: 'grave', titulo: 'Publicidade no primeiro semestre de ano de eleição municipal acima da média',
    baseLegal: 'Lei 9.504/1997, art. 73, VII e § 14 (redação da Lei 14.356/2022)', fonteJuridica: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/lei/l14356.htm', vigenteDesde: '2022-06-01',
    descricao: 'Soma o que foi empenhado e não cancelado com publicidade de janeiro a junho do ano da eleição e compara com 6 vezes a média mensal dos três anos anteriores.', condicoes: 'Eleições municipais a partir de 2024, com os quatro exercícios lidos por inteiro.', dadosNecessarios: 'Empenhos de quatro exercícios.', excecoes: 'A lei manda corrigir a média pelo IPCA, o que o sistema não faz: a média real é maior. Publicidade legal (editais e atos oficiais) tem tratamento próprio.',
    parametrosPadrao: {},
    async semDados(db) {
      const lidos = await anosComEmpenhos(db), hoje = new Date().getUTCFullYear();
      return [2024, 2028, 2032].filter((a) => a <= hoje).some((a) => [0, 1, 2, 3].every((i) => lidos.has(a - i))) ? null : 'faltam exercícios de empenhos para calcular a média de três anos';
    },
    async avaliar(db) {
      const lidos = await anosComEmpenhos(db), hoje = new Date().getUTCFullYear(), out: Achado[] = [];
      const docs = new Set((await base(db)).filter((c) => c.categoria === 'Publicidade e comunicação').map((c) => c.fornecedorDoc));
      for (const ano of [2024, 2028, 2032].filter((a) => a <= hoje && [0, 1, 2, 3].every((i) => lidos.has(a - i)))) {
        const es = (await db.empenho.findMany({ where: { ano: { gte: ano - 3, lte: ano } }, select: { id: true, ano: true, data: true, valor: true, anulado: true, credorDoc: true, credorNome: true, descricao: true } })).filter((e) => docs.has(e.credorDoc) || falaDePublicidade(e.descricao));
        const liquido = (l: typeof es) => soma(l, (e) => e.valor - e.anulado), antes = es.filter((e) => e.ano < ano), sem = es.filter((e) => e.ano === ano && e.data.getUTCMonth() < 6);
        const limite = (liquido(antes) * 6n) / 36n, gasto = liquido(sem);
        if (!antes.length || gasto <= limite) continue;
        out.push({
          chaveUnica: `IC22:${ano}`, entidade: 'indicador', entidadeId: String(ano), confianca: 'baixa',
          resumo: `Publicidade empenhada de janeiro a junho de ${ano}: ${brl(gasto)}; seis vezes a média mensal dos três anos anteriores: ${brl(limite)} (sem correção pelo IPCA)`, valorEncontrado: brl(gasto),
          evidencias: [...[3, 2, 1].map((i) => ev(`Empenhado em ${ano - i}`, brl(liquido(es.filter((e) => e.ano === ano - i))))), ...[...sem].sort((a, b) => (b.valor > a.valor ? 1 : -1)).slice(0, 10).map((e) => ev(`${data(e.data)} · ${e.credorNome}`, `${brl(e.valor - e.anulado)} · ${e.descricao.slice(0, 140)}`))],
          limitacoes: 'A despesa com publicidade foi identificada pelo texto do empenho e pelos contratos de publicidade. O cálculo oficial corrige os valores pelo IPCA e cabe ao jurídico eleitoral.',
        });
      }
      return out;
    },
  },
  {
    codigo: 'IC23', versao: 1, gravidade: 'atencao', titulo: 'Compra por ata de registro de preços de outro órgão',
    baseLegal: 'Lei 14.133/2021, art. 86, §§ 2º a 5º (redação da Lei 14.770/2023)', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Lista os contratos cuja licitação, no PNCP, é de outro órgão, ou cujo texto fala em adesão ou carona. A adesão é permitida, mas exige justificar a vantagem, comparar preços e ter o aceite do gerenciador e do fornecedor.', condicoes: 'Contrato no PNCP ou texto publicado que cite a adesão.', dadosNecessarios: 'CNPJ do órgão da licitação e textos do contrato.', excecoes: 'Compra feita por consórcio de que o município participa: não é adesão.',
    parametrosPadrao: { valorGraveReais: 1000000 },
    async avaliar(db, p) {
      const cs = await base(db), ids = cs.map((c) => c.id), textos = new Map<number, string>();
      const municipio = CNPJ_MUNICIPIO[cs[0]?.prefeituraId ?? ''] ?? '';
      const some = (id: number, t: string) => { if (!textos.has(id) && citaAtaExterna(t)) textos.set(id, t); };
      for (const d of await emLotes(ids, (l) => db.dotacaoContrato.findMany({ where: { contratoId: { in: l } }, select: { contratoId: true, descricao: true } }))) some(d.contratoId, d.descricao);
      for (const d of await emLotes(ids, (l) => db.documentoPublico.findMany({ where: { contratoId: { in: l } }, select: { contratoId: true, titulo: true } }))) some(d.contratoId!, d.titulo);
      return cs.flatMap((c) => {
        some(c.id, c.objeto);
        const compra = c.pncp?.numeroCompra ?? '', orgao = compra.slice(0, 14), deOutro = /^\d{14}-/.test(compra) && !!municipio && orgao.slice(0, 8) !== municipio.slice(0, 8), texto = textos.get(c.id);
        if (!deOutro && !texto) return [];
        return [doContrato(c, 'IC23', {
          resumo: `${nome(c)}: compra de ${brl(c.valorAtual)} por ata de outro órgão${deOutro ? ` (licitação ${compra})` : ''}`, valorEncontrado: brl(c.valorAtual), confianca: deOutro ? 'alta' : 'media',
          gravidade: c.valorAtual >= BigInt(Math.round(Number(p.valorGraveReais ?? 1000000) * 100)) ? 'grave' : 'atencao',
          evidencias: [ev('Objeto', c.objeto.slice(0, 300)), ...(deOutro ? [ev('Órgão da licitação', `CNPJ ${orgao}`, PNCP)] : []), ...(texto ? [ev('Texto publicado', texto.slice(0, 300))] : [])],
          limitacoes: 'Conferir no processo: justificativa da vantagem, comparação de preços, aceite do órgão gerenciador e do fornecedor, limite de 50% de cada item por órgão e do dobro no total da ata.',
        })];
      });
    },
  },
  {
    codigo: 'IC24', versao: 1, gravidade: 'atencao', titulo: 'Repasse a entidade sem o instrumento citado no empenho',
    baseLegal: 'Lei 13.019/2014, arts. 10, 24, 32, 38 e 63 a 71; Lei 4.320/1964, arts. 16 e 17', fonteJuridica: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l13019compilado.htm', vigenteDesde: '2017-01-01',
    descricao: 'Soma por entidade e exercício os repasses a instituições sem fins lucrativos (elementos 3350 e 4450) cujo histórico não cita convênio, termo de colaboração ou de fomento, parceria, contrato, resolução ou lei.', condicoes: 'Total acima do valor mínimo e de metade dos repasses do ano à entidade.', dadosNecessarios: 'Elemento de despesa e histórico do empenho.', excecoes: 'Associação de municípios, caixa escolar e fundo público ficam de fora; repasse previsto em lei específica.',
    parametrosPadrao: { valorMinimoReais: 50000 },
    async avaliar(db, p) {
      const es = await db.empenho.findMany({ where: { ano: { gte: await anoInicial(db) }, OR: [{ contaDespesa: { startsWith: '3350' } }, { contaDespesa: { startsWith: '4450' } }] }, select: { id: true, numero: true, ano: true, data: true, credorDoc: true, credorNome: true, descricao: true, valor: true, anulado: true } });
      const g = new Map<string, typeof es>();
      for (const e of es) if (!ENTIDADE_DE_MUNICIPIOS.test(normalizar(e.credorNome))) g.set(`${e.ano}:${e.credorDoc || normalizar(e.credorNome)}`, [...(g.get(`${e.ano}:${e.credorDoc || normalizar(e.credorNome)}`) ?? []), e]);
      return [...g].flatMap(([k, todos]) => {
        const l = todos.filter((e) => !citaInstrumento(e.descricao) && !/ANUIDADE|CONTRIBUICAO ANUAL/.test(normalizar(e.descricao))), v = soma(l, (e) => e.valor - e.anulado);
        // se a maior parte dos repasses do ano cita o termo, o que falta é só texto incompleto
        return v <= BigInt(Math.round(Number(p.valorMinimoReais ?? 50000) * 100)) || v * 2n < soma(todos, (e) => e.valor - e.anulado) ? [] : [{
          chaveUnica: `IC24:${k}`, entidade: 'empenho' as const, entidadeId: String(l[0].id), confianca: 'baixa' as const,
          resumo: `${l[0].credorNome}: ${brl(v)} repassados em ${l[0].ano} sem citar o instrumento da parceria`, valorEncontrado: brl(v),
          evidencias: [ev('Total repassado no ano', brl(soma(todos, (e) => e.valor - e.anulado))), ...l.slice(0, 15).map((e) => ev(`Empenho ${e.numero}, ${data(e.data)}`, `${brl(e.valor - e.anulado)} · ${e.descricao.slice(0, 180)}`))],
          limitacoes: 'O instrumento pode existir e só não ter sido citado. A prestação de contas das parcerias não está no portal: pedir à secretaria responsável.',
        }];
      });
    },
  },
  {
    codigo: 'IC25', versao: 1, gravidade: 'grave', titulo: 'Despesa liquidada antes da assinatura do contrato',
    baseLegal: 'Lei 14.133/2021, arts. 91 e 95, § 2º; Lei 8.666/1993, art. 60, parágrafo único; Lei 4.320/1964, arts. 60 e 63', fonteJuridica: LEI, vigenteDesde: '1993-06-22',
    descricao: 'Aponta contrato com liquidação ou pagamento de empenho confirmado em data anterior à assinatura, com mais de N dias de diferença.', condicoes: 'Vínculo confirmado e data de assinatura publicada.', dadosNecessarios: 'Datas de assinatura, liquidação e pagamento.', excecoes: 'Data de assinatura digitada errada no portal; substituição do contrato por outro instrumento (art. 95).',
    parametrosPadrao: { toleranciaDias: 5 },
    async avaliar(db, p) {
      return (await base(db)).flatMap((c) => {
        if (!c.assinatura) return [];
        const corte = c.assinatura.getTime() - Number(p.toleranciaDias ?? 5) * DIA, antes = c.empenhos.filter((e) => e.certeza === 'alta').flatMap((e) => e.liquidacoes.filter((l) => l.data.getTime() < corte).map((l) => ({ e, l })));
        if (!antes.length) return [];
        const v = soma(antes, (x) => x.l.valor);
        return [doContrato(c, 'IC25', {
          resumo: `${nome(c)}: assinado em ${data(c.assinatura)}, mas ${brl(v)} foram liquidados antes`, valorEncontrado: brl(v), confianca: 'media',
          evidencias: [ev('Assinatura', data(c.assinatura)), ev('Início da vigência', data(c.inicio)), ...antes.slice(0, 15).map(({ e, l }) => ev(`Empenho ${e.numero}`, `liquidado ${brl(l.valor)} em ${data(l.data)} · vínculo: ${e.motivo}`))],
          limitacoes: 'A data de assinatura do portal pode estar errada ou ser a de um termo posterior.',
        })];
      });
    },
  },
  {
    codigo: 'IC26', versao: 1, gravidade: 'grave', titulo: 'Serviço pago por indenização ou com empenho feito depois',
    baseLegal: 'Lei 4.320/1964, art. 60; Lei 14.133/2021, arts. 95, § 2º, e 149; Lei 8.666/1993, art. 59, parágrafo único', fonteJuridica: 'https://www.planalto.gov.br/ccivil_03/leis/l4320.htm', vigenteDesde: '1964-05-05',
    descricao: 'Aponta empenho a empresa cujo próprio histórico fala em indenização por serviço prestado, em empenho a posteriori ou em falta de empenho prévio.', condicoes: 'Credor pessoa jurídica e valor acima do mínimo.', dadosNecessarios: 'Histórico do empenho.', excecoes: 'Desapropriação, decisão judicial, indenização trabalhista, folha de pagamento, seguro e subsídio previsto em lei ficam de fora.',
    parametrosPadrao: { valorMinimoReais: 5000 },
    async avaliar(db, p) {
      const min = BigInt(Math.round(Number(p.valorMinimoReais ?? 5000) * 100));
      const es = await db.empenho.findMany({ where: { ano: { gte: await anoInicial(db) }, OR: ['indeniza', 'indemniza', 'posteriori', 'empenho prévio', 'empenho previo'].map((t) => ({ descricao: { contains: t, mode: 'insensitive' as const } })) }, select: { id: true, numero: true, data: true, credorDoc: true, credorNome: true, descricao: true, valor: true, anulado: true } });
      return es.filter((e) => empresa({ fornecedorDoc: e.credorDoc }) && !/^FOLHA\b/i.test(e.credorNome) && e.valor - e.anulado >= min && pagoSemCobertura(e.descricao)).map((e) => ({
        chaveUnica: `IC26:${e.id}`, entidade: 'empenho' as const, entidadeId: String(e.id), confianca: 'media' as const,
        resumo: `${e.credorNome}: empenho ${e.numero}, de ${brl(e.valor - e.anulado)}, pode indicar serviço prestado sem contrato vigente ou sem empenho prévio`, valorEncontrado: brl(e.valor - e.anulado),
        evidencias: [ev('Empenho', `${e.numero}, de ${data(e.data)}`), ev('Histórico publicado', e.descricao.slice(0, 500))],
        limitacoes: 'A indenização pode ser devida a quem prestou o serviço de boa-fé. Conferir o parecer jurídico, a prova da execução, o preço e a apuração de responsabilidade no processo.',
      }));
    },
  },
  {
    codigo: 'IC27', versao: 1, gravidade: 'grave', titulo: 'Dispensa emergencial longa ou repetida com a mesma empresa',
    baseLegal: 'Lei 14.133/2021, art. 75, VIII e § 6º; Lei 8.666/1993, art. 24, IV (contratos antigos)', fonteJuridica: LEI, vigenteDesde: '1993-06-22',
    descricao: 'Aponta contrato por dispensa que o PNCP registra no art. 75, VIII, ou cujo objeto fala em emergência, e que passou do prazo máximo (1 ano na lei nova, 180 dias na antiga, com tolerância de 5 dias para seis meses de calendário), ou que repete, em até um ano, outra dispensa emergencial da mesma empresa na mesma categoria, com os dois contratos a partir do valor mínimo configurado.', condicoes: 'Modalidade dispensa no portal da Prefeitura e emergência declarada no amparo legal do PNCP ou no objeto. Sem a modalidade no portal a regra não aponta: o PNCP às vezes liga o contrato à compra errada.', dadosNecessarios: 'Modalidade, objeto, vigência e fornecedor.', excecoes: 'Nova emergência diferente da primeira; prazo definido por decisão judicial; entrega já concluída com vigência ainda aberta.',
    parametrosPadrao: { diasLeiNova: 366, diasLeiAntiga: 185, intervaloDias: 365, valorMinimoReais: 100000 },
    async avaliar(db, p) {
      const cs = (await base(db)).filter((c) => ehDispensa(c.modalidade) && (ehEmergencial(c.objeto) || dispensaEmergencial(c.pncp?.fundamento ?? '')) && c.inicio && c.fim), out: Achado[] = [];
      for (const c of cs) {
        const dias = Math.round((c.fim!.getTime() - c.inicio!.getTime()) / DIA), nova = Number(p.diasLeiNova ?? 366), antiga = Number(p.diasLeiAntiga ?? 185);
        const max = c.regime.regime === 'Lei 8.666/1993' ? antiga : nova, duvida = c.regime.regime === 'indefinido' && dias > antiga && dias <= nova;
        const relevante = (x: { valorAtual: bigint }) => x.valorAtual >= BigInt(Math.round(Number(p.valorMinimoReais ?? 100000) * 100));
        const anterior = empresa(c) && relevante(c) ? cs.filter((x) => x.id !== c.id && relevante(x) && x.fornecedorDoc === c.fornecedorDoc && x.categoria === c.categoria && x.inicio! < c.inicio! && c.inicio!.getTime() - x.fim!.getTime() <= Number(p.intervaloDias ?? 365) * DIA).sort((a, b) => b.inicio!.getTime() - a.inicio!.getTime())[0] : undefined;
        if (dias <= max && !duvida && !anterior) continue;
        out.push(doContrato(c, 'IC27', {
          resumo: `${nome(c)}: dispensa emergencial ${dias > max || duvida ? `com ${dias} dias de vigência` : ''}${(dias > max || duvida) && anterior ? ' e ' : ''}${anterior ? `depois de outra da mesma empresa, a ${anterior.numero}/${anterior.ano}` : ''}`,
          valorEncontrado: `${dias} dias`, confianca: c.regime.confirmado || dias > nova ? 'media' : 'baixa', gravidade: dias <= max && !anterior ? 'atencao' : undefined,
          evidencias: [ev('Fundamento', c.pncp?.fundamento || 'o objeto fala em emergência', c.pncp?.fundamento ? PNCP : undefined), ev('Vigência', `${data(c.inicio)} a ${data(c.fim)}`), ev('Prazo máximo', duvida ? `180 dias pela Lei 8.666 ou 1 ano pela Lei 14.133` : `${max} dias`, c.regime.motivo), ev('Valor', `${brl(c.valorInicial)} no início, ${brl(c.valorAtual)} hoje`), ev('Pago com vínculo confirmado', brl(c.conc.confirmado.pago)), ...(anterior ? [linha(anterior)] : [])],
          limitacoes: 'O portal não informa o inciso da dispensa nem o regime jurídico, e o objeto pode ter sido entregue antes do fim da vigência. A regra sobre repetir a empresa tem interpretação do STF: o Jurídico precisa conferir.',
        }));
      }
      return out;
    },
  },
];
