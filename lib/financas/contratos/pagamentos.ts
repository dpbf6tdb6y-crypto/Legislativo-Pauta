// Pagamentos que podem ser o mesmo lançado duas vezes. Coincidência de valor, sozinha, nunca basta:
// parcelas mensais iguais e o mesmo gasto dividido entre fontes de recurso são o normal.

export interface PagamentoAnalise {
  idOrigem: number; numero: string; data: Date; valor: bigint; retido: bigint | null;
  empenho: { id: number; numero: string; credorDoc: string; credorNome: string; contaDespesa: string; descricao: string; fonte: string; orgao: string; unidade: string; projeto: string; liquidacoes: { valor: bigint; data: Date }[]; totalPago: bigint; totalLiquidado: bigint };
}
export interface Coincidencia {
  tipo: 'registro_repetido' | 'possivel_duplicidade';
  pagamentos: PagamentoAnalise[];
  motivo: string;
}

const DIA = 86400000;
const norm = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();

export function pagamentosCoincidentes(pags: PagamentoAnalise[], janelaDias = 10): Coincidencia[] {
  const out: Coincidencia[] = [];
  const grupos = new Map<string, PagamentoAnalise[]>();
  for (const p of pags) {
    // pessoal e encargos repetem valores todo mês por natureza; estorno é negativo
    if (p.valor <= 0n || p.empenho.contaDespesa.startsWith('31') || !p.empenho.credorDoc) continue;
    const k = `${p.empenho.credorDoc}|${p.valor}`;
    const g = grupos.get(k);
    if (g) g.push(p); else grupos.set(k, [p]);
  }
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => a.data.getTime() - b.data.getTime() || a.idOrigem - b.idOrigem);
    for (let i = 1; i < g.length; i++) {
      const a = g[i - 1], b = g[i];
      if (b.data.getTime() - a.data.getTime() > janelaDias * DIA) continue;
      if (a.empenho.id === b.empenho.id) {
        if (a.numero === b.numero && a.numero !== '' && a.data.getTime() === b.data.getTime()) {
          out.push({ tipo: 'registro_repetido', pagamentos: [a, b], motivo: 'mesmo empenho, número, data e valor: pode ser o portal repetindo a linha' });
          continue;
        }
        // cada pagamento tem a sua liquidação do mesmo valor: são parcelas
        const bruto = (p: PagamentoAnalise) => p.valor + (p.retido ?? 0n);
        const liqs = a.empenho.liquidacoes.filter((l) => l.valor === bruto(a) || l.valor === bruto(b)).length;
        const iguais = g.filter((p) => p.empenho.id === a.empenho.id).length;
        if (liqs >= iguais) continue;
        // sem liquidação que cubra: só aponta se o empenho pagou mais do que liquidou
        if (a.empenho.totalPago <= a.empenho.totalLiquidado) continue;
        out.push({ tipo: 'possivel_duplicidade', pagamentos: [a, b], motivo: 'mesmo empenho e valor, em datas próximas, e o empenho pagou mais do que liquidou' });
      } else {
        // conta dividida entre secretarias, projetos ou fontes repete histórico e valor sem ser duplicidade
        if ((['orgao', 'unidade', 'projeto'] as const).some((k) => a.empenho[k] !== b.empenho[k])) continue;
        if (norm(a.empenho.descricao) !== norm(b.empenho.descricao) || a.empenho.fonte !== b.empenho.fonte || norm(a.empenho.descricao).length < 20) continue;
        out.push({ tipo: 'possivel_duplicidade', pagamentos: [a, b], motivo: 'dois empenhos da mesma unidade e projeto, com o mesmo histórico, credor, fonte e valor, pagos em datas próximas' });
      }
    }
  }
  return out;
}
