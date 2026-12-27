// Etapas da coleta noturna que são da inteligência de contratos: histórico das mudanças e comparação de contratos.
import type { DbPrefeitura } from '@/lib/financas/db';
import type { ContratoC, EmpenhoC } from '@/lib/financas/conectores/tipos';
import { contratosSemelhantes } from './semelhanca';
import { anoInicial, carregarContratos } from './dados';
import { CAMPOS_CONTRATO, diferencas, mudancasEmpenho, registrarMudancas, type Mudanca } from './historico';

/** Compara a lista do portal com a gravada. Chamar ANTES de gravar; devolve uma função que registra depois da gravação. */
export async function prepararHistoricoContratos(db: DbPrefeitura, novos: ContratoC[]) {
  const antes = new Map((await db.contrato.findMany()).map((c) => [c.idOrigem, c]));
  const primeiraCarga = antes.size === 0;
  return async (coletaId: number) => {
    const agora = new Date();
    const ids = new Set(novos.map((c) => c.idOrigem));
    const depois = new Map((await db.contrato.findMany({ select: { id: true, idOrigem: true } })).map((c) => [c.idOrigem, c.id]));
    const ms: Mudanca[] = [];
    if (!primeiraCarga)
      for (const c of novos) {
        const a = antes.get(c.idOrigem), id = depois.get(c.idOrigem)!;
        const base = { entidade: 'contrato', entidadeId: String(id), contratoId: id, evidencia: `Contrato ${c.numero}/${c.ano}, código ${c.idOrigem} no portal` };
        if (!a) { ms.push({ ...base, tipo: 'novo', novo: `${c.numero}/${c.ano} · ${c.fornecedorNome}` }); continue; }
        if (a.sumiuEm) ms.push({ ...base, tipo: 'voltou' });
        for (const d of diferencas(a, c, CAMPOS_CONTRATO)) ms.push({ ...base, tipo: 'alterado', ...d });
      }
    // sair da lista não apaga nada: o registro fica, com a data em que sumiu
    const sumiram = [...antes.values()].filter((a) => !ids.has(a.idOrigem) && !a.sumiuEm);
    for (const a of sumiram) ms.push({ entidade: 'contrato', entidadeId: String(a.id), contratoId: a.id, tipo: 'sumiu', anterior: `${a.numero}/${a.ano} · ${a.fornecedorNome}`, evidencia: `código ${a.idOrigem} não veio na lista do portal` });
    if (sumiram.length) await db.contrato.updateMany({ where: { id: { in: sumiram.map((a) => a.id) } }, data: { sumiuEm: agora } });
    await db.contrato.updateMany({ where: { idOrigem: { in: [...ids] } }, data: { vistoEm: agora, sumiuEm: null } });
    await registrarMudancas(db, 'portal', coletaId, ms);
    return { mudancas: ms.length, sumiram: sumiram.length };
  };
}

/** Lê o empenho como estava antes da releitura. null = empenho novo. */
export const empenhoAntes = (db: DbPrefeitura, idOrigem: number) =>
  db.empenho.findFirst({ where: { idOrigem }, include: { liquidacoes: true, pagamentos: true } });

export async function historicoEmpenho(db: DbPrefeitura, coletaId: number, antes: Awaited<ReturnType<typeof empenhoAntes>>, e: EmpenhoC, id: number, cargaInicial: boolean) {
  const lig = await db.ligacaoContratoEmpenho.findFirst({ where: { empenhoId: id, certeza: 'alta' } });
  const base = { entidadeId: String(id), contratoId: lig?.contratoId ?? null, evidencia: `Empenho ${e.numero}, código ${e.idOrigem} no portal` };
  if (!antes) {
    if (!cargaInicial) await registrarMudancas(db, 'portal', coletaId, [{ ...base, entidade: 'empenho', tipo: 'novo', novo: `${e.numero} · ${e.credorNome}` }]);
    return;
  }
  const ms = mudancasEmpenho(antes, e);
  if (ms.length) await registrarMudancas(db, 'portal', coletaId, ms.map((m) => ({ ...base, ...m })));
}

/** Recalcula os pares parecidos. O que uma pessoa já revisou continua com a revisão. */
export async function atualizarSemelhancas(db: DbPrefeitura, prefeituraId: string, hoje = new Date()) {
  const cs = (await carregarContratos(db, hoje, { desde: await anoInicial(db) })).filter((c) => !c.sumiuEm);
  const pares = contratosSemelhantes(cs);
  const antes = new Map((await db.semelhancaContrato.findMany()).map((s) => [`${s.contratoAId}|${s.contratoBId}`, s]));
  const criar: Parameters<typeof db.semelhancaContrato.createMany>[0]['data'] = [];
  const iguais: number[] = [];
  for (const p of pares) {
    const dados = { classificacao: p.classificacao, textoBp: p.textoBp, sinais: JSON.stringify(p.sinais), ultimaVezEm: hoje };
    const ja = antes.get(`${p.a}|${p.b}`);
    if (!ja) (criar as object[]).push({ prefeituraId, contratoAId: p.a, contratoBId: p.b, primeiraVezEm: hoje, ...dados });
    else if (ja.classificacao === p.classificacao && ja.textoBp === p.textoBp && ja.sinais === dados.sinais) iguais.push(ja.id);
    else await db.semelhancaContrato.updateMany({ where: { id: ja.id }, data: dados });
  }
  for (let i = 0; i < iguais.length; i += 5000) await db.semelhancaContrato.updateMany({ where: { id: { in: iguais.slice(i, i + 5000) } }, data: { ultimaVezEm: hoje } });
  for (let i = 0; i < (criar as object[]).length; i += 500) await db.semelhancaContrato.createMany({ data: (criar as any[]).slice(i, i + 500) });
  const n = (k: string) => pares.filter((p) => p.classificacao === k).length;
  return { comparados: cs.length, pares: pares.length, sobreposicao: n('sobreposicao'), conferencia: n('conferencia'), insuficiente: n('insuficiente') };
}
