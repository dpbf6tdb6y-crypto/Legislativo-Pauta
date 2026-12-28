// O que mudou nas fontes entre uma coleta e outra. As linhas gravadas não se alteram nem se apagam (lib/financas/db.ts).
import type { DbPrefeitura } from '@/lib/financas/db';
import { brl } from '@/lib/financas/dinheiro';

export interface Mudanca { entidade: string; entidadeId: string; contratoId?: number | null; tipo: 'novo' | 'alterado' | 'sumiu' | 'voltou'; campo?: string; anterior?: string; novo?: string; evidencia?: string }

const texto = (v: unknown): string =>
  v === null || v === undefined ? '' : typeof v === 'bigint' ? brl(v) : v instanceof Date ? v.toISOString().slice(0, 10).split('-').reverse().join('/') : String(v);

/** Compara os campos escolhidos de dois registros. */
export function diferencas(antes: Record<string, any>, depois: Record<string, any>, campos: Record<string, string>) {
  return Object.entries(campos).filter(([k]) => texto(antes[k]) !== texto(depois[k])).map(([k, rotulo]) => ({ campo: rotulo, anterior: texto(antes[k]), novo: texto(depois[k]) }));
}

export const CAMPOS_CONTRATO: Record<string, string> = {
  valorInicial: 'valor inicial', valorAtual: 'valor atual', inicio: 'início da vigência', fim: 'fim da vigência', situacao: 'situação', fornecedorDoc: 'CNPJ do fornecedor',
  fornecedorNome: 'fornecedor', objeto: 'objeto', assinatura: 'data de assinatura', publicacaoData: 'data de publicação', modalidade: 'modalidade', processo: 'processo',
};
export const CAMPOS_EMPENHO: Record<string, string> = { valor: 'valor empenhado', anulado: 'valor anulado', credorDoc: 'CNPJ do credor', descricao: 'histórico' };

export async function registrarMudancas(db: DbPrefeitura, fonte: string, coletaId: number | null, ms: Mudanca[]) {
  for (let i = 0; i < ms.length; i += 500)
    await db.alteracaoRegistro.createMany({
      data: ms.slice(i, i + 500).map((m) => ({
        prefeituraId: '', fonte, coletaId, entidade: m.entidade, entidadeId: m.entidadeId, contratoId: m.contratoId ?? null, tipo: m.tipo,
        campo: m.campo ?? '', anterior: (m.anterior ?? '').slice(0, 2000), novo: (m.novo ?? '').slice(0, 2000), evidencia: (m.evidencia ?? '').slice(0, 500),
      })),
    });
}

interface EvLiq { idOrigem: number; numero: string; data: Date; valor: bigint }
/** Mudanças de um empenho já conhecido: valores do cabeçalho, eventos novos e eventos que sumiram da fonte. */
export function mudancasEmpenho(
  antes: Record<string, any> & { liquidacoes: EvLiq[]; pagamentos: EvLiq[] }, depois: Record<string, any> & { liquidacoes: EvLiq[]; pagamentos: EvLiq[] },
): Omit<Mudanca, 'entidadeId'>[] {
  const out: Omit<Mudanca, 'entidadeId'>[] = diferencas(antes, depois, CAMPOS_EMPENHO).map((d) => ({ entidade: 'empenho', tipo: 'alterado' as const, ...d }));
  const ev = (e: EvLiq) => `nº ${e.numero}, ${texto(e.data)}, ${brl(e.valor)}`;
  for (const [k, rotulo] of [['liquidacoes', 'liquidação'], ['pagamentos', 'pagamento']] as const) {
    const a = new Map(antes[k].map((e) => [e.idOrigem, e])), d = new Map(depois[k].map((e) => [e.idOrigem, e]));
    for (const [id, e] of d) {
      const x = a.get(id);
      if (!x) out.push({ entidade: 'empenho', tipo: 'novo', campo: rotulo, novo: ev(e) });
      else if (x.valor !== e.valor || texto(x.data) !== texto(e.data)) out.push({ entidade: 'empenho', tipo: 'alterado', campo: rotulo, anterior: ev(x), novo: ev(e) });
    }
    for (const [id, e] of a) if (!d.has(id)) out.push({ entidade: 'empenho', tipo: 'sumiu', campo: rotulo, anterior: ev(e) });
  }
  return out;
}
