// Exercícios anteriores dentro da coleta noturna: lê os empenhos (com liquidações e pagamentos) do ano mais recente para o mais antigo,
// um pedaço por noite, até completar. O que falta de cada ano fica guardado em FonteColeta ("empenhos_2024"), então a noite seguinte
// continua do ponto em que parou, sem listar tudo de novo. Ano completo não é lido outra vez.
import type { DbPrefeitura } from '@/lib/financas/db';
import { anoInicial, emLotes } from '@/lib/financas/contratos/dados';
import type { Conector, EmpenhoC } from '@/lib/financas/conectores/tipos';

export const fonteDoAno = (ano: number) => `empenhos_${ano}`;
interface Andamento { total: number; meses: number; pendentes: number[]; completo: boolean }
const vazio = (): Andamento => ({ total: 0, meses: 0, pendentes: [], completo: false });
const ler = (resumo: string | undefined): Andamento => { try { return { ...vazio(), ...JSON.parse(resumo ?? '{}') }; } catch { return vazio(); } };

export interface OpcoesAnteriores {
  desde?: number; ate: number; // hora (ms) em que para, mesmo sem terminar
  hoje?: Date; pausaMs?: number; paralelo?: number; log?: (m: string) => void;
  gravar: (e: EmpenhoC) => Promise<void>;
}

/** Empenhos de um exercício: quantos o portal informa e quantos já estão guardados. */
export async function coberturaPorAno(db: DbPrefeitura, desde: number, hoje = new Date()) {
  const [fontes, grupos, pagos] = await Promise.all([
    db.fonteColeta.findMany({ where: { fonte: { startsWith: 'empenhos_' } } }),
    db.empenho.groupBy({ by: ['ano'], where: { ano: { gte: desde } }, _count: { _all: true } }),
    db.contrato.groupBy({ by: ['ano'], where: { ano: { gte: desde } }, _count: { _all: true, detalheLidoEm: true } }),
  ]);
  return Array.from({ length: hoje.getUTCFullYear() - desde + 1 }, (_, i) => hoje.getUTCFullYear() - i).map((ano) => {
    const a = fontes.find((f) => f.fonte === fonteDoAno(ano)), r = ler(a?.resumo), c = pagos.find((x) => x.ano === ano);
    return { ano, corrente: ano === hoje.getUTCFullYear(), total: r.meses === 12 ? r.total : null, guardados: grupos.find((g) => g.ano === ano)?._count._all ?? 0, completo: r.completo, contratos: c?._count._all ?? 0, paginasLidas: c?._count.detalheLidoEm ?? 0, ultima: a?.ultimaTentativa ?? null };
  });
}

export async function coletarAnteriores(db: DbPrefeitura, con: Conector, op: OpcoesAnteriores) {
  if (!con.idsEmpenhosDoMes) return { motivo: 'a fonte não lista empenhos por mês' };
  const desde = op.desde ?? await anoInicial(db);
  const hoje = op.hoje ?? new Date(), out: Record<string, unknown> = {};
  const passou = () => Date.now() >= op.ate;
  for (let ano = hoje.getUTCFullYear() - 1; ano >= desde; ano--) {
    const fonte = fonteDoAno(ano), antes = await db.fonteColeta.findFirst({ where: { fonte } });
    const a = ler(antes?.resumo);
    if (a.completo) continue;
    if (passou()) { out[ano] = 'fica para a próxima coleta'; break; }
    if (!antes) await db.fonteColeta.createMany({ data: [{ prefeituraId: '', fonte }], skipDuplicates: true });
    const guardar = (erro = '') => db.fonteColeta.updateMany({ where: { fonte }, data: { ultimaTentativa: new Date(), ...(erro ? { falhasSeguidas: { increment: 1 }, erro } : { ultimoSucesso: new Date(), falhasSeguidas: 0, erro: '' }), resumo: JSON.stringify(a) } });
    try {
      while (a.meses < 12 && !passou()) {
        const mes = a.meses + 1, r = await con.idsEmpenhosDoMes(ano, mes, op.log);
        if (r.ids.length !== r.totalInformado) throw new Error(`lista de empenhos ${ano}/${mes} incompleta: ${r.ids.length} de ${r.totalInformado}`);
        // durante a atualização da madrugada o portal responde, mas mostra tudo em branco: mês fechado sem nenhum empenho não vale como lido
        if (r.totalInformado === 0) throw new Error(`lista de empenhos ${ano}/${mes} veio vazia: o portal pode estar em atualização`);
        const conhecidos = new Set((await db.empenho.findMany({ where: { idOrigem: { in: r.ids } }, select: { idOrigem: true } })).map((e) => e.idOrigem));
        a.pendentes.push(...r.ids.filter((i) => !conhecidos.has(i)));
        a.total += r.totalInformado; a.meses = mes;
        await guardar();
      }
      // o que outra coleta gravou depois da listagem não precisa ser lido de novo
      const guardados = new Set((await emLotes(a.pendentes, (ids) => db.empenho.findMany({ where: { idOrigem: { in: ids } }, select: { idOrigem: true } }))).map((e) => e.idOrigem));
      const fila = a.pendentes.filter((i) => !guardados.has(i)), feitos = new Set<number>();
      let pos = 0, seguidas = 0, falhas = 0;
      const salvar = async () => { a.pendentes = fila.filter((i) => !feitos.has(i)); await guardar(); };
      const trabalhador = async () => {
        while (pos < fila.length && seguidas < 30 && !passou()) {
          const id = fila[pos++];
          try {
            const e = await con.empenho(id);
            if (!e) throw new Error(`empenho ${id}: página em branco`);
            await op.gravar(e);
            feitos.add(id); seguidas = 0;
          } catch { seguidas++; falhas++; }
          if (feitos.size && feitos.size % 500 === 0) { op.log?.(`empenhos ${ano}: ${feitos.size}/${fila.length}`); await salvar(); }
          await new Promise((ok) => setTimeout(ok, op.pausaMs ?? 150));
        }
      };
      await Promise.all(Array.from({ length: op.paralelo ?? 3 }, trabalhador));
      a.pendentes = fila.filter((i) => !feitos.has(i));
      a.completo = a.meses === 12 && a.pendentes.length === 0;
      if (seguidas >= 30) throw new Error(`empenhos ${ano}: ${seguidas} leituras seguidas sem resposta`);
      await guardar();
      out[ano] = { noPortal: a.total, lidos: feitos.size, faltam: a.pendentes.length, falhas, completo: a.completo };
      if (!a.completo) break; // acabou o tempo (ou houve falha): os anos mais antigos esperam
    } catch (e: any) {
      await guardar(String(e?.message ?? e).slice(0, 500));
      op.log?.(`AVISO exercícios anteriores: ${e?.message ?? e}`);
      out[ano] = { falhou: String(e?.message ?? e) };
      break; // o portal falhou: continua amanhã do mesmo ponto
    }
  }
  return out;
}

/** Pagamento sem desconto e portal em atualização mostram a mesma página vazia. Antes de aceitar "sem desconto",
 *  confere se um empenho já conhecido ainda abre (a resposta boa vale por 20 s). */
export function conferirPortalNoAr(db: DbPrefeitura, con: Conector, validadeMs = 20_000) {
  let id: number | null | undefined, boaAte = 0;
  return async () => {
    if (Date.now() < boaAte) return;
    if (id === undefined) id = (await db.empenho.findFirst({ orderBy: { id: 'desc' }, select: { idOrigem: true } }))?.idOrigem ?? null;
    if (id !== null && !(await con.empenho(id))) throw new Error('o portal está mostrando páginas em branco: pode estar em atualização');
    boaAte = Date.now() + validadeMs;
  };
}

/** Descontos dos pagamentos de anos anteriores, só dos empenhos com contrato comprovado (os outros não entram em conta de contrato). */
export async function retencoesDosContratos(db: DbPrefeitura, prefeituraId: string, con: Conector, op: { ate: number; pausaMs?: number; log?: (m: string) => void }) {
  const ligs = await db.ligacaoContratoEmpenho.findMany({ where: { certeza: 'alta' }, select: { empenhoId: true } }), certos = new Set(ligs.map((l) => l.empenhoId));
  const lidas = new Set((await db.retencaoLeitura.findMany({ select: { pagamentoIdOrigem: true } })).map((x) => x.pagamentoIdOrigem));
  const fila = (await db.pagamento.findMany({ select: { idOrigem: true, empenhoId: true }, orderBy: { data: 'desc' } })).filter((p) => certos.has(p.empenhoId) && !lidas.has(p.idOrigem)).map((p) => p.idOrigem);
  let pos = 0, lidos = 0, falhas = 0, seguidas = 0;
  const noAr = conferirPortalNoAr(db, con);
  const trabalhador = async () => {
    while (pos < fila.length && seguidas < 30 && Date.now() < op.ate) {
      const id = fila[pos++];
      try {
        const itens = await con.retencoesDoPagamento(id);
        if (!itens.length) await noAr();
        await db.retencao.deleteMany({ where: { pagamentoIdOrigem: id } });
        if (itens.length) await db.retencao.createMany({ data: itens.map((x) => ({ ...x, prefeituraId })) });
        await db.retencaoLeitura.create({ data: { prefeituraId, pagamentoIdOrigem: id, total: itens.reduce((s, x) => s + x.valor, 0n), itens: itens.length } });
        lidos++; seguidas = 0;
      } catch { falhas++; seguidas++; }
      if (lidos && lidos % 1000 === 0) op.log?.(`descontos: ${lidos}/${fila.length}`);
      await new Promise((ok) => setTimeout(ok, op.pausaMs ?? 150));
    }
  };
  await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
  return { lidos, falhas, faltam: fila.length - lidos };
}
