// Contratos parecidos e possível sobreposição. Função pura; quem decide é uma pessoa.
import { categoria, cosseno, palavras, unidadesCitadas, vetores, type Vetor } from './texto';

export type Classificacao = 'conferencia' | 'sobreposicao' | 'insuficiente';
export const ROTULO_SEMELHANCA: Record<Classificacao | 'justificavel', string> = {
  justificavel: 'Semelhança justificável',
  conferencia: 'Semelhança que merece conferência',
  sobreposicao: 'Possível sobreposição contratual',
  insuficiente: 'Informações insuficientes',
};

export interface ContratoComparavel {
  id: number; objeto: string; inicio: Date | null; fim: Date | null; processo: string; edital: string; modalidade: string;
  fornecedorDoc: string; valorAtual: bigint; vigente: boolean; secretaria: string | null;
}
export interface Par { a: number; b: number; textoBp: number; classificacao: Classificacao; sinais: string[] }

export const LIMIAR = { conferencia: 0.55, sobreposicao: 0.6, diasSobrepostos: 30 };
const DIA = 86400000;

export function diasEmComum(a: ContratoComparavel, b: ContratoComparavel): number | null {
  if (!a.inicio || !a.fim || !b.inicio || !b.fim) return null;
  const ini = Math.max(a.inicio.getTime(), b.inicio.getTime()), fim = Math.min(a.fim.getTime(), b.fim.getTime());
  return Math.max(0, Math.round((fim - ini) / DIA) + 1);
}

export function classificarPar(a: ContratoComparavel, b: ContratoComparavel, texto: number): Par | null {
  if (texto < LIMIAR.conferencia) return null;
  const dias = diasEmComum(a, b);
  if (dias !== null && dias < LIMIAR.diasSobrepostos) return null; // um sucede o outro: continuidade, não sobreposição
  const sinais = [`objetos ${Math.round(texto * 100)}% semelhantes (${categoria(a.objeto)})`];
  const ua = unidadesCitadas(a.objeto), ub = unidadesCitadas(b.objeto);
  const mesmaUnidade = ua.filter((u) => ub.includes(u));
  const unidadesDiferentes = ua.length > 0 && ub.length > 0 && !mesmaUnidade.length;
  const mesmaSecretaria = !!a.secretaria && a.secretaria === b.secretaria;
  const mesmaLicitacao = (!!a.processo && a.processo === b.processo) || (!!a.edital && a.edital === b.edital);
  // dois imóveis alugados no mesmo bairro são dois imóveis, não o mesmo objeto
  const imoveis = categoria(a.objeto) === 'Locação de imóvel' && categoria(b.objeto) === 'Locação de imóvel';
  if (imoveis) sinais.push('locação de imóveis: conferir se é o mesmo endereço');
  if (dias === null) sinais.push('falta data de início ou de fim em um dos contratos');
  else sinais.push(`vigências coincidem por ${dias} dias`);
  if (mesmaUnidade.length) sinais.push(`mesma unidade citada: ${mesmaUnidade.join(', ')}`);
  if (unidadesDiferentes) sinais.push(`unidades diferentes: ${ua.join(', ')} × ${ub.join(', ')}`);
  if (mesmaSecretaria) sinais.push(`mesma secretaria (pelos empenhos): ${a.secretaria}`);
  else if (a.secretaria && b.secretaria) sinais.push('secretarias diferentes (pelos empenhos)');
  else sinais.push('secretaria de um dos contratos não identificada');
  if (mesmaLicitacao) sinais.push('mesma licitação ou processo: pode ser divisão em lotes');
  if (a.fornecedorDoc && a.fornecedorDoc === b.fornecedorDoc) sinais.push('mesmo fornecedor');
  if (/CREDENCIAMENTO/i.test(`${a.objeto} ${b.objeto}`)) sinais.push('objeto cita credenciamento: vários prestadores ao mesmo tempo podem ser o esperado');
  const classificacao: Classificacao = dias === null ? 'insuficiente'
    : texto >= LIMIAR.sobreposicao && !imoveis && !unidadesDiferentes && !mesmaLicitacao && (mesmaUnidade.length > 0 || mesmaSecretaria) ? 'sobreposicao'
      : 'conferencia';
  return { a: Math.min(a.id, b.id), b: Math.max(a.id, b.id), textoBp: Math.round(texto * 10000), classificacao, sinais };
}

/** Pares parecidos: todos os que têm um contrato vigente e, entre encerrados, os de possível sobreposição. Índice por palavra: só compara quem tem palavra em comum. */
export function contratosSemelhantes(cs: ContratoComparavel[]): Par[] {
  const ps = cs.map((c) => palavras(c.objeto));
  const vs: Vetor[] = vetores(ps);
  const indice = new Map<string, number[]>();
  const out: Par[] = [];
  for (let i = 0; i < cs.length; i++) {
    if (ps[i].length < 2) continue; // objeto vago demais para comparar
    const somas = new Map<number, number>();
    for (const [p, x] of vs[i]) for (const j of indice.get(p) ?? []) somas.set(j, (somas.get(j) ?? 0) + x * vs[j].get(p)!);
    for (const [j, s] of somas) {
      const par = classificarPar(cs[i], cs[j], Math.min(1, s));
      // entre dois encerrados, só interessa a possível sobreposição
      if (par && (cs[i].vigente || cs[j].vigente || par.classificacao === 'sobreposicao')) out.push(par);
    }
    for (const p of vs[i].keys()) { const l = indice.get(p); if (l) l.push(i); else indice.set(p, [i]); }
  }
  return out.sort((x, y) => y.textoBp - x.textoBp);
}

/** Grupos de objetos parecidos (ligação simples) dentro de uma lista já filtrada. Usado no possível fracionamento. */
export function agruparPorObjeto<T extends { objeto: string }>(itens: T[], limiar = 0.6): T[][] {
  const vs = vetores(itens.map((i) => palavras(i.objeto)));
  const pai = itens.map((_, i) => i);
  const raiz = (i: number): number => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  for (let i = 0; i < itens.length; i++) for (let j = 0; j < i; j++) if (vs[i].size > 1 && vs[j].size > 1 && cosseno(vs[i], vs[j]) >= limiar) pai[raiz(i)] = raiz(j);
  const g = new Map<number, T[]>();
  itens.forEach((it, i) => g.set(raiz(i), [...(g.get(raiz(i)) ?? []), it]));
  return [...g.values()];
}
