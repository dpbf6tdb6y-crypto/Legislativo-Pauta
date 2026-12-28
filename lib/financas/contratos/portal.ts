// Página de cada contrato no portal: itens com acréscimos, despesas lançadas (a prova do vínculo com o empenho) e anexos.
// Lê primeiro quem nunca foi lido, depois os vigentes lidos há mais tempo. Uma parte por noite; o resto fica para a seguinte.
import type { DbPrefeitura } from '@/lib/financas/db';
import type { Conector } from '@/lib/financas/conectores/tipos';
import { brl } from '@/lib/financas/dinheiro';
import { ehVigente } from '@/lib/financas/painel/contratos';
import { registrarMudancas } from './historico';

const DIA = 86400000;
export interface OpcoesPortal { max?: number; ate?: number; hoje?: Date; pausaMs?: number; log?: (m: string) => void }

export async function coletarPaginasContratos(db: DbPrefeitura, prefeituraId: string, con: Conector, coletaId: number | null, op: OpcoesPortal = {}) {
  if (!con.detalheContrato) return { lidos: 0, motivo: 'a fonte não tem página de contrato' };
  const hoje = op.hoje ?? new Date();
  const todos = await db.contrato.findMany({ where: { sumiuEm: null }, select: { id: true, idOrigem: true, ano: true, situacao: true, fim: true, detalheLidoEm: true, valorItens: true } });
  // encerrado há mais de 6 meses não muda mais: basta uma leitura
  const muda = (c: (typeof todos)[number]) => ehVigente(c.situacao) || (c.fim !== null && hoje.getTime() - c.fim.getTime() < 180 * DIA);
  const pend = todos.filter((c) => !c.detalheLidoEm || (muda(c) && hoje.getTime() - c.detalheLidoEm.getTime() > 6 * DIA))
    .sort((a, b) => (a.detalheLidoEm?.getTime() ?? 0) - (b.detalheLidoEm?.getTime() ?? 0) || b.ano - a.ano || b.idOrigem - a.idOrigem);
  const vez = pend.slice(0, op.max ?? 600);
  let lidos = 0, seguidas = 0, pos = 0;
  const falhas: number[] = [];
  const trabalhador = async () => {
    while (pos < vez.length && seguidas < 10 && (!op.ate || Date.now() < op.ate)) {
      const c = vez[pos++];
      try {
        const d = await con.detalheContrato!(c.idOrigem);
        // página em branco (portal em atualização) não apaga o que já foi lido
        if (d && !d.itens.length && !d.dotacoes.length && !d.anexos.length && c.valorItens !== null) throw new Error('a página veio sem itens nem despesas, e antes tinha');
        if (d) {
          const soma = (k: 'totalAnterior' | 'totalAtual') => d.itens.reduce((s, i) => s + i[k], 0n), valorItens = d.itens.length ? soma('totalAtual') : null;
          await db.$transaction(async (tx) => {
            await tx.itemContrato.deleteMany({ where: { contratoId: c.id } });
            await tx.dotacaoContrato.deleteMany({ where: { contratoId: c.id } });
            if (d.itens.length) await tx.itemContrato.createMany({ data: d.itens.map((i) => ({ prefeituraId, contratoId: c.id, ...i })), skipDuplicates: true });
            if (d.dotacoes.length) await tx.dotacaoContrato.createMany({ data: d.dotacoes.map((x) => ({ prefeituraId, contratoId: c.id, ...x })), skipDuplicates: true });
            await tx.contrato.updateMany({ where: { id: c.id }, data: { valorItens, valorItensInicial: d.itens.length ? soma('totalAnterior') : null, detalheLidoEm: hoje } });
          }, { timeout: 60_000, maxWait: 30_000 });
          // o anexo só abre pela página do contrato: o endereço guardado é o da página, com o código do anexo
          const pagina = con.enderecoContrato?.(c.idOrigem) ?? `contrato:${c.idOrigem}`;
          if (d.anexos.length) await db.documentoPublico.createMany({ data: d.anexos.map((a) => ({ prefeituraId, fonte: 'portal', url: `${pagina}#anexo-${a.idOrigem}`, titulo: a.titulo, tipo: a.tipo, contratoId: c.id, publicadoEm: a.data })), skipDuplicates: true });
          if (c.detalheLidoEm && c.valorItens !== null && valorItens !== null && c.valorItens !== valorItens)
            await registrarMudancas(db, 'portal', coletaId, [{ entidade: 'contrato', entidadeId: String(c.id), contratoId: c.id, tipo: 'alterado', campo: 'valor dos itens', anterior: brl(c.valorItens), novo: brl(valorItens), evidencia: pagina }]);
          lidos++;
        }
        seguidas = 0;
      } catch (e: any) {
        seguidas++; falhas.push(c.idOrigem);
        op.log?.(`AVISO página do contrato ${c.idOrigem}: ${e?.message ?? e}`);
      }
      await new Promise((ok) => setTimeout(ok, op.pausaMs ?? 150));
    }
  };
  await Promise.all([trabalhador(), trabalhador()]);
  if (seguidas >= 10) throw new Error(`páginas dos contratos: ${seguidas} falhas seguidas; o resto fica para a próxima coleta`);
  return { lidos, falhas: falhas.length, faltam: pend.length - lidos };
}
