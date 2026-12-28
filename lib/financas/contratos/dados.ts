// Busca no banco tudo o que a inteligência de contratos usa, já conciliado. Uma leitura por chamada.
import type { DbPrefeitura } from '@/lib/financas/db';
import { montarParametros } from '@/lib/compliance/faixas';
import { ehVigente, SITUACAO_VIGENTE } from '@/lib/financas/painel/contratos';
import { conciliarContrato, type Conciliacao, type EmpenhoFin } from './conciliacao';
import { regimeJuridico, type RegimeDeduzido } from './legal';
import { categoria } from './texto';

/** Consultas com listas grandes de ids, em partes (o Postgres aceita até 32 mil parâmetros). */
export async function emLotes<T, R>(ids: T[], fn: (lote: T[]) => Promise<R[]>, tamanho = 10_000): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < ids.length; i += tamanho) for (const r of await fn(ids.slice(i, i + tamanho))) out.push(r);
  return out;
}

/** Exercícios em que a etapa de empenhos terminou bem pelo menos uma vez. */
export async function anosComEmpenhos(db: DbPrefeitura): Promise<Set<number>> {
  const cs = await db.coleta.findMany({ where: { resumo: { contains: '"empenhos ' } }, select: { resumo: true } });
  const anteriores = (await db.fonteColeta.findMany({ where: { fonte: { startsWith: 'empenhos_' }, resumo: { contains: '"completo":true' } }, select: { fonte: true } })).map((f) => Number(f.fonte.slice(9)));
  return new Set([...cs.flatMap((c) => [...c.resumo.matchAll(/"empenhos (\d{4})"/g)].map((m) => Number(m[1]))), ...anteriores]);
}

/** Primeiro ano analisado ("Parâmetros e prazos", padrão 2021). Contrato mais antigo só entra se estiver vigente. */
export async function anoInicial(db: DbPrefeitura): Promise<number> {
  return montarParametros(await db.parametroCompliance.findMany({ where: { chave: 'contratosDesdeAno' } })).contratosDesdeAno;
}
export const filtroPeriodo = (desde: number) => ({ OR: [{ ano: { gte: desde } }, { situacao: { startsWith: SITUACAO_VIGENTE } }] });

/**
 * O "valor atual" da lista do portal não acompanha os aditivos; a soma dos itens da página do contrato, sim.
 * Só vale quando os itens partem do valor inicial do contrato (diferença de até 1%): senão a página tem erro de preenchimento.
 */
export function valorAtualizado(c: { valorInicial: bigint; valorAtual: bigint; valorItens: bigint | null; valorItensInicial: bigint | null }): { valor: bigint; pelosItens: boolean } {
  const { valorInicial: ini, valorItens: v, valorItensInicial: base } = c;
  if (v === null || base === null || v <= 0n || ini <= 0n) return { valor: c.valorAtual, pelosItens: false };
  const dif = base > ini ? base - ini : ini - base;
  return dif * 100n <= ini ? { valor: v, pelosItens: v !== c.valorAtual } : { valor: c.valorAtual, pelosItens: false };
}

export type ContratoBanco = Awaited<ReturnType<DbPrefeitura['contrato']['findMany']>>[number];
export type PncpBanco = Awaited<ReturnType<DbPrefeitura['contratoPncp']['findMany']>>[number];
export type TermoBanco = Awaited<ReturnType<DbPrefeitura['termoContrato']['findMany']>>[number];

export interface ContratoCompleto extends ContratoBanco {
  vigente: boolean;
  /** `valorAtual` aqui já é o atualizado; este é o que a lista do portal mostra */
  valorCadastro: bigint;
  valorPelosItens: boolean;
  secretaria: string | null;
  categoria: string;
  regime: RegimeDeduzido;
  empenhos: EmpenhoFin[];
  conc: Conciliacao;
  pncp: PncpBanco | null; // só com vínculo confirmado
  termos: TermoBanco[];
}

export async function carregarContratos(db: DbPrefeitura, hoje = new Date(), filtro: { ids?: number[]; desde?: number } = {}): Promise<ContratoCompleto[]> {
  const porId = filtro.ids ? { id: { in: filtro.ids } } : filtro.desde ? filtroPeriodo(filtro.desde) : {}, porContrato = filtro.ids ? { contratoId: { in: filtro.ids } } : {};
  const [contratos, ligs, anos, rps, pncps] = await Promise.all([
    db.contrato.findMany({ where: porId, orderBy: { id: 'asc' } }),
    db.ligacaoContratoEmpenho.findMany({ where: porContrato }),
    anosComEmpenhos(db),
    db.restoPagar.findMany({ where: { anulado: { gt: 0 } }, select: { empenhoIdOrigem: true, anulado: true } }),
    db.contratoPncp.findMany({ where: { vinculo: 'confirmado', ...(filtro.ids ? { contratoId: { in: filtro.ids } } : { contratoId: { not: null } }) } }),
  ]);
  const empIds = [...new Set(ligs.map((l) => l.empenhoId))];
  const [emps, liqs, pags, termos] = await Promise.all([
    emLotes(empIds, (ids) => db.empenho.findMany({ where: { id: { in: ids } }, select: { id: true, idOrigem: true, numero: true, ano: true, data: true, tipo: true, orgao: true, descricao: true, contaDespesa: true, valor: true, anulado: true, inconsistencia: true } })),
    emLotes(empIds, (ids) => db.liquidacao.findMany({ where: { empenhoId: { in: ids } }, orderBy: { data: 'asc' } })),
    emLotes(empIds, (ids) => db.pagamento.findMany({ where: { empenhoId: { in: ids } }, orderBy: { data: 'asc' } })),
    emLotes(pncps.map((p) => p.id), (ids) => db.termoContrato.findMany({ where: { contratoPncpId: { in: ids }, excluido: false }, orderBy: { assinatura: 'asc' } })),
  ]);
  const ret = await emLotes(pags.map((p) => p.idOrigem), (ids) => db.retencaoLeitura.findMany({ where: { pagamentoIdOrigem: { in: ids } }, select: { pagamentoIdOrigem: true, total: true } }));
  const retido = new Map(ret.map((r) => [r.pagamentoIdOrigem, r.total]));
  const rpc = new Map<number, bigint>();
  for (const r of rps) rpc.set(r.empenhoIdOrigem, (rpc.get(r.empenhoIdOrigem) ?? 0n) + r.anulado);
  const agrupar = <T,>(xs: T[], k: (x: T) => number) => { const m = new Map<number, T[]>(); for (const x of xs) { const l = m.get(k(x)); if (l) l.push(x); else m.set(k(x), [x]); } return m; };
  const liqDe = agrupar(liqs, (l) => l.empenhoId), pagDe = agrupar(pags, (p) => p.empenhoId), ligDe = agrupar(ligs, (l) => l.contratoId);
  const empDe = new Map(emps.map((e) => [e.id, e])), pncpDe = new Map(pncps.map((p) => [p.contratoId!, p])), termosDe = agrupar(termos, (t) => t.contratoPncpId);

  return contratos.map((bruto) => {
    const { valor, pelosItens } = valorAtualizado(bruto), c = { ...bruto, valorAtual: valor };
    const empenhos: EmpenhoFin[] = (ligDe.get(c.id) ?? []).flatMap((l) => {
      const e = empDe.get(l.empenhoId);
      return e ? [{ ...e, liquidacoes: liqDe.get(e.id) ?? [], pagamentos: pagDe.get(e.id) ?? [], certeza: l.certeza, motivo: l.motivo }] : [];
    });
    // secretaria: só pelos empenhos confirmados; a que mais empenhou
    const porOrgao = new Map<string, bigint>();
    for (const e of empenhos) if (e.certeza === 'alta' && e.orgao) porOrgao.set(e.orgao, (porOrgao.get(e.orgao) ?? 0n) + e.valor - e.anulado);
    const secretaria = [...porOrgao].sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : a[0].localeCompare(b[0])))[0]?.[0] ?? null;
    const pncp = pncpDe.get(c.id) ?? null;
    return {
      ...c, valorCadastro: bruto.valorAtual, valorPelosItens: pelosItens, vigente: ehVigente(c.situacao), secretaria, categoria: categoria(c.objeto), regime: regimeJuridico(c), empenhos,
      conc: conciliarContrato(c, empenhos, retido, rpc, anos, hoje), pncp, termos: pncp ? termosDe.get(pncp.id) ?? [] : [],
    };
  });
}

/** Data em que cada fonte foi lida com sucesso pela última vez. */
export async function dataDosDados(db: DbPrefeitura): Promise<Date | null> {
  const a = await db.arquivoBruto.findFirst({ where: { tipo: 'contratos' }, orderBy: { baixadoEm: 'desc' }, select: { baixadoEm: true } });
  return a?.baixadoEm ?? null;
}

export const FONTES_NOVAS: Record<string, string> = {
  pncp: 'Contratos no PNCP', pncp_detalhes: 'Termos, documentos e itens no PNCP', sancoes: 'Sanções (CEIS e CNEP)', documentos: 'Leitura dos documentos públicos', empresas: 'Cadastro do CNPJ (Receita Federal)',
};
/** A fonte já respondeu bem alguma vez? Sem isso, a ausência de registro não significa nada. */
export async function fonteLida(db: DbPrefeitura, fonte: keyof typeof FONTES_NOVAS | string) {
  const f = await db.fonteColeta.findFirst({ where: { fonte } });
  return f?.ultimoSucesso ?? null;
}

/** Data da última comparação de contratos. Par com data anterior deixou de aparecer: fica no banco, mas não conta nas telas nem nas regras. */
export async function ultimaComparacao(db: DbPrefeitura): Promise<Date> {
  return (await db.semelhancaContrato.aggregate({ _max: { ultimaVezEm: true } }))._max.ultimaVezEm ?? new Date(0);
}
