// O que as telas da inteligência de contratos mostram. As contas ficam aqui (testáveis); a tela só desenha.
import type { DbPrefeitura } from '@/lib/financas/db';
import { coberturaPorAno } from '@/lib/financas/coleta/anteriores';
import { frescorFontes, idadeDias } from '@/lib/financas/coleta/frescor';
import { diasAte } from '@/lib/financas/painel/contratos';
import { lerProblemas } from '@/lib/compliance/problemas';
import { ehContratacaoDireta } from './legal';
import { anoInicial, carregarContratos, emLotes, FONTES_NOVAS, ultimaComparacao, type ContratoCompleto } from './dados';
import { NAO_CONFIRMADA } from './conciliacao';
import { divergenciasPncp } from './fontes';
import { qualidadeContrato, verificarDocumentos, type DocResumo, type Qualidade, type SituacaoDocumento } from './qualidade';
import { normalizar } from './texto';

export type ApontamentoBanco = Awaited<ReturnType<DbPrefeitura['apontamento']['findMany']>>[number];
export interface ApontamentoLigado extends ApontamentoBanco { contratoId: number | null; fase: string; responsavel: string; prazo: string; vencido: boolean }

/** Regras que falam de contrato ou da despesa dele (as antigas e as novas). */
export const REGRAS_DE_CONTRATO = /^(IC\d+|C\d\w*|O3)$/;

/** As que comparam valores: contrato, empenho, liquidação e pagamento. */
export const REGRAS_FINANCEIRAS = ['IC01', 'IC02', 'IC03', 'IC12', 'IC16', 'IC21', 'IC25', 'O3', 'C4'];

/** Apontamentos com o contrato (direto ou pelo empenho de vínculo confirmado) e o andamento no fluxo que já existe. Não cria nada. */
export async function apontamentosLigados(db: DbPrefeitura, hoje = new Date()): Promise<ApontamentoLigado[]> {
  const aps = (await db.apontamento.findMany({ orderBy: { id: 'desc' } })).filter((a) => REGRAS_DE_CONTRATO.test(a.regraCodigo));
  const emps = [...new Set(aps.filter((a) => a.entidade === 'empenho').map((a) => Number(a.entidadeId)))];
  const lig = new Map((await emLotes(emps, (ids) => db.ligacaoContratoEmpenho.findMany({ where: { empenhoId: { in: ids }, certeza: 'alta' } }))).map((l) => [l.empenhoId, l.contratoId]));
  const pbs = new Map((await emLotes(aps.map((a) => `apontamento:${a.id}`), (ks) => lerProblemas(db, ks))).map((p) => [p.chave, p.estado]));
  const dia = hoje.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  return aps.map((a) => {
    const e = pbs.get(`apontamento:${a.id}`), fase = e?.fase ?? 'levantado', prazo = e?.prazo ?? '';
    return { ...a, contratoId: a.entidade === 'contrato' ? Number(a.entidadeId) : a.entidade === 'empenho' ? lig.get(Number(a.entidadeId)) ?? null : null, fase, responsavel: e?.responsavel ?? '', prazo, vencido: !!prazo && prazo < dia && fase !== 'resolvido' };
  });
}
export const emAberto = (a: ApontamentoLigado) => a.fase !== 'resolvido' && a.status !== 'improcedente';

export interface FiltroContratos { exercicio?: string; secretaria?: string; fornecedor?: string; modalidade?: string; situacao?: string; gravidade?: string; risco?: string; aviso?: string }
export interface LinhaVisao { c: ContratoCompleto; aps: ApontamentoLigado[]; qualidade: { nivel: Qualidade; motivos: string[] } }

export function filtrarVisao(ls: LinhaVisao[], f: FiltroContratos, hoje: Date): LinhaVisao[] {
  const forn = normalizar(f.fornecedor ?? ''), doc = (f.fornecedor ?? '').replace(/\D/g, '');
  return ls.filter(({ c, aps, qualidade }) =>
    (!f.exercicio || c.ano === Number(f.exercicio)) &&
    (!f.secretaria || (f.secretaria === '__sem' ? !c.secretaria : c.secretaria === f.secretaria)) &&
    (!forn || normalizar(c.fornecedorNome).includes(forn) || (doc.length >= 4 && c.fornecedorDoc.includes(doc))) &&
    (!f.modalidade || c.modalidade === f.modalidade) &&
    (!f.situacao || (f.situacao === 'vigentes' ? c.vigente : f.situacao === 'encerrados' ? !c.vigente : c.situacao === f.situacao)) &&
    (!f.gravidade || aps.some((a) => a.gravidade === f.gravidade)) && (!f.risco || aps.some((a) => a.regraCodigo === f.risco)) &&
    (!f.aviso || (f.aviso === 'alertas' ? aps.length > 0 : f.aviso === 'incompletos' ? qualidade.nivel !== 'DADOS SUFICIENTES' : f.aviso === 'insuficientes' ? qualidade.nivel === 'DADOS INSUFICIENTES'
      : f.aviso === 'vencendo' ? venceLogo(c, hoje) : f.aviso === 'nao_confirmados' ? c.conc.situacao === NAO_CONFIRMADA : true)));
}
export const venceLogo = (c: { vigente: boolean; fim: Date | null }, hoje: Date, dias = 90) => { if (!c.vigente || !c.fim) return false; const d = diasAte(c.fim, hoje); return d >= 0 && d <= dias; };

const somaDe = <T,>(xs: T[], f: (x: T) => bigint) => xs.reduce((s, x) => s + f(x), 0n);
export function totaisVisao(ls: LinhaVisao[], hoje: Date) {
  const conf = (k: 'empenhado' | 'liquidado' | 'pago') => somaDe(ls, (l) => l.c.conc.confirmado[k]);
  return {
    total: ls.length, vigentes: ls.filter((l) => l.c.vigente).length, encerrados: ls.filter((l) => !l.c.vigente).length,
    contratado: somaDe(ls, (l) => l.c.valorInicial), atualizado: somaDe(ls, (l) => l.c.valorAtual), empenhado: conf('empenhado'), liquidado: conf('liquidado'), pago: conf('pago'),
    comAlertas: ls.filter((l) => l.aps.length).length, incompletos: ls.filter((l) => l.qualidade.nivel !== 'DADOS SUFICIENTES').length, vencendo: ls.filter((l) => venceLogo(l.c, hoje)).length,
    vinculoConfirmado: ls.filter((l) => l.c.conc.situacao === 'confirmada').length, naoConfirmados: ls.filter((l) => l.c.conc.situacao === NAO_CONFIRMADA).length,
  };
}

/** Situação dos dados: vai no pé de toda tela e nos arquivos exportados. */
export async function situacaoDados(db: DbPrefeitura, hoje = new Date()) {
  const desde = await anoInicial(db);
  const [cobertura, fontes, novas, faixa, ligadas] = await Promise.all([
    coberturaPorAno(db, desde, hoje), frescorFontes(db), db.fonteColeta.findMany(), db.empenho.aggregate({ _min: { data: true }, _max: { data: true } }), db.chave.findFirst({ where: { nome: 'coleta_fontes_publicas' } }),
  ]);
  const c = fontes.find((f) => f.chave === 'contratos')!, e = fontes.find((f) => f.chave === 'empenhos')!;
  const atrasada = idadeDias(c.baixadoEm, hoje) > 2, faltam = cobertura.filter((x) => !x.corrente && !x.completo);
  const limitacoes = [`Período analisado: contratos de ${desde} em diante, e os mais antigos que ainda estão vigentes.`, 'Só entram nos totais os empenhos com prova de vínculo: a despesa aparece na página do contrato no portal, o texto cita o contrato, o processo ou o edital, ou uma pessoa confirmou.', ...(faltam.length ? [`Empenhos ainda não carregados por inteiro: ${faltam.map((x) => x.ano).join(', ')}. Os totais desses anos estão incompletos.`] : []), 'A falta de alerta não garante regularidade.'];
  if (atrasada) limitacoes.unshift(c.baixadoEm ? 'ATENÇÃO: a lista de contratos está sem atualização há mais de 2 dias.' : 'ATENÇÃO: a lista de contratos ainda não foi coletada.');
  const semLer = Object.entries(FONTES_NOVAS).filter(([k]) => !novas.find((n) => n.fonte === k)?.ultimoSucesso).map(([, n]) => n);
  if (semLer.length) limitacoes.push(`Fontes ainda não lidas: ${semLer.join('; ')}.`);
  return { portal: c.portal, coleta: c.baixadoEm, empenhos: e.baixadoEm, de: faixa._min.data, ate: faixa._max.data, atrasada, limitacoes, novas, fontes, cobertura, publicasLigadas: ligadas?.ligada ?? false };
}

const resumoDoc = (d: { tipo: string; titulo: string; situacao: string; confianca: string; extracao: string }): DocResumo => ({ tipo: d.tipo, titulo: d.titulo, situacao: d.situacao, confianca: d.confianca, campos: [...new Set((JSON.parse(d.extracao) as { campo: string }[]).map((x) => x.campo))] });

export async function carregarVisao(db: DbPrefeitura, hoje = new Date()): Promise<LinhaVisao[]> {
  const [cs, aps, docs, fontes] = await Promise.all([carregarContratos(db, hoje, { desde: await anoInicial(db) }), apontamentosLigados(db, hoje), db.documentoPublico.groupBy({ by: ['contratoId'], where: { situacao: 'lido', contratoId: { not: null } }, _count: { _all: true } }), frescorFontes(db)]);
  const lidos = new Map(docs.map((d) => [d.contratoId!, d._count._all])), atrasada = idadeDias(fontes.find((f) => f.chave === 'contratos')?.baixadoEm ?? null, hoje) > 2;
  const de = new Map<number, ApontamentoLigado[]>();
  for (const a of aps) if (a.contratoId && emAberto(a)) de.set(a.contratoId, [...(de.get(a.contratoId) ?? []), a]);
  return cs.map((c) => ({ c, aps: de.get(c.id) ?? [], qualidade: qualidadeContrato(c, c.conc, { documentosLidos: lidos.get(c.id) ?? 0, pncpConfirmado: !!c.pncp, divergencias: c.pncp ? divergenciasPncp(c, c.pncp, c.termos).length : 0, fonteAtrasada: atrasada }) }));
}

/** Tudo de um contrato, para a tela de detalhe. */
export async function carregarContrato(db: DbPrefeitura, id: number, hoje = new Date()) {
  const [c] = await carregarContratos(db, hoje, { ids: [id] });
  if (!c) return null;
  const [docs, historico, pares, aps, sancoes, dados] = await Promise.all([
    db.documentoPublico.findMany({ where: { contratoId: id }, orderBy: { publicadoEm: 'asc' }, select: { id: true, fonte: true, url: true, titulo: true, tipo: true, situacao: true, erro: true, publicadoEm: true, baixadoEm: true, sha256: true, metodo: true, confianca: true, extracao: true, conferidoPor: true, conferidoEm: true } }),
    db.alteracaoRegistro.findMany({ where: { contratoId: id }, orderBy: { id: 'desc' }, take: 100 }),
    db.semelhancaContrato.findMany({ where: { ultimaVezEm: await ultimaComparacao(db), OR: [{ contratoAId: id }, { contratoBId: id }] }, orderBy: { textoBp: 'desc' }, take: 20 }),
    apontamentosLigados(db, hoje), db.sancaoFornecedor.findMany({ where: { documento: c.fornecedorDoc } }), situacaoDados(db, hoje),
  ]);
  const publicos = docs.filter((d) => d.fonte !== 'verificacao'), humanos = docs.filter((d) => d.fonte === 'verificacao');
  const divergencias = c.pncp ? divergenciasPncp(c, c.pncp, c.termos) : [];
  const verificacoes: { item: string; situacao: SituacaoDocumento | 'inexistente'; detalhe: string }[] = verificarDocumentos({ consultado: !!c.pncp?.detalhesLidosDe, possuiDocumento: c.possuiDocumento, docs: publicos.map(resumoDoc), termos: c.termos.length, direta: ehContratacaoDireta(c.modalidade) });
  // só uma pessoa, com o processo na mão, pode dizer que o documento não existe
  for (const h of humanos) { const v = verificacoes.find((x) => x.item === h.titulo); if (v && v.situacao !== 'encontrado' && h.situacao === 'inexistente') { v.situacao = 'inexistente'; v.detalhe = `${h.erro} (${h.conferidoPor}, ${h.conferidoEm?.toLocaleDateString('pt-BR')})`; } }
  return {
    c, docs: publicos, historico, pares, aps: aps.filter((a) => a.contratoId === id), sancoes, dados, divergencias, verificacoes,
    qualidade: qualidadeContrato(c, c.conc, { documentosLidos: publicos.filter((d) => d.situacao === 'lido').length, pncpConfirmado: !!c.pncp, divergencias: divergencias.length, fonteAtrasada: dados.atrasada }),
  };
}

export interface Fornecedor { doc: string; nome: string; contratos: ContratoCompleto[]; vigentes: number; contratado: bigint; atualizado: bigint; empenhado: bigint; liquidado: bigint; pago: bigint; comVinculo: boolean; secretarias: string[]; termos: number; alertas: number }
export function porFornecedor(ls: LinhaVisao[]): Fornecedor[] {
  const g = new Map<string, LinhaVisao[]>();
  for (const l of ls) { const k = l.c.fornecedorDoc || `sem:${l.c.fornecedorNome}`; const x = g.get(k); if (x) x.push(l); else g.set(k, [l]); }
  return [...g].map(([k, l]) => {
    const conf = (x: 'empenhado' | 'liquidado' | 'pago') => somaDe(l, (y) => y.c.conc.confirmado[x]);
    return {
      doc: k.startsWith('sem:') ? '' : k, nome: l.at(-1)!.c.fornecedorNome, contratos: l.map((x) => x.c), vigentes: l.filter((x) => x.c.vigente).length, contratado: somaDe(l, (x) => x.c.valorInicial), atualizado: somaDe(l, (x) => x.c.valorAtual),
      comVinculo: l.some((x) => x.c.conc.situacao === 'confirmada'), empenhado: conf('empenhado'), liquidado: conf('liquidado'), pago: conf('pago'), secretarias: [...new Set(l.map((x) => x.c.secretaria).filter((x): x is string => !!x))].sort(), termos: l.reduce((s, x) => s + x.c.termos.length, 0), alertas: l.reduce((s, x) => s + x.aps.length, 0),
    };
  }).sort((a, b) => (b.atualizado > a.atualizado ? 1 : b.atualizado < a.atualizado ? -1 : a.nome.localeCompare(b.nome)));
}
