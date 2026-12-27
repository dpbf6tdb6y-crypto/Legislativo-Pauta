// Comparação de preços unitários entre itens realmente comparáveis (mesma descrição e mesma unidade).
import { normalizar, palavras } from './texto';

export interface ItemPreco { numeroCompra: string; item: number; descricao: string; unidade: string; quantidade: string; valorUnitario: string; data: Date | null }
export interface GrupoPreco<T> { chave: string; itens: T[]; menor: T; maior: T; pct: number }

export function compararPrecos<T extends ItemPreco>(itens: T[], minimoPct: number, janelaDias = 366): GrupoPreco<T>[] {
  const g = new Map<string, T[]>();
  for (const i of itens) {
    const ps = palavras(i.descricao), v = Number(i.valorUnitario);
    // descrição genérica ("serviço", "material diverso") ou valor global disfarçado de unitário não se compara
    if (ps.length < 3 || !(v > 0) || !i.data || /^(SERVICO|SV|GLOBAL|VERBA|VB|CONJUNTO|LOTE)S?$/.test(normalizar(i.unidade))) continue;
    // números contam: "papel 75 g" e "papel 90 g" são itens diferentes
    const numeros = (normalizar(i.descricao).match(/\d+/g) ?? []).sort().join('-');
    const k = `${ps.sort().join(' ')}|${numeros}|${normalizar(i.unidade)}`;
    g.set(k, [...(g.get(k) ?? []), i]);
  }
  const out: GrupoPreco<T>[] = [];
  for (const [k, l] of g) {
    if (new Set(l.map((i) => i.numeroCompra)).size < 2) continue;
    let melhor: { a: T; b: T; pct: number } | null = null;
    for (const a of l) for (const b of l) {
      if (a.numeroCompra === b.numeroCompra || Math.abs(a.data!.getTime() - b.data!.getTime()) > janelaDias * 86400000) continue;
      const pct = Math.round((Number(b.valorUnitario) / Number(a.valorUnitario) - 1) * 100);
      if (pct > minimoPct && (!melhor || pct > melhor.pct)) melhor = { a, b, pct };
    }
    if (melhor) out.push({ chave: k.slice(0, 180), itens: l, menor: melhor.a, maior: melhor.b, pct: melhor.pct });
  }
  return out.sort((a, b) => b.pct - a.pct);
}
