// Banco em memória só para os testes da tela Hoje: entende o pouco do Prisma que ela usa.
// Os dados são FICTÍCIOS e não representam nenhum município.
type Linha = Record<string, any>;

const compara = (a: any, b: any) => {
  const x = a instanceof Date ? a.getTime() : a, y = b instanceof Date ? b.getTime() : b;
  return x === y ? 0 : x > y ? 1 : -1;
};

function bate(l: Linha, where: any): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, c]: [string, any]) => {
    if (k === 'AND') return (c as any[]).every((w) => bate(l, w));
    if (k === 'OR') return (c as any[]).some((w) => bate(l, w));
    if (k === 'prefeituraId_chave') return bate(l, c);
    const v = l[k];
    if (c === null || typeof c !== 'object' || c instanceof Date) return compara(v, c) === 0;
    return Object.entries(c).every(([op, x]: [string, any]) => {
      if (op === 'in') return x.includes(v);
      if (op === 'notIn') return !x.includes(v);
      if (op === 'not') return v !== x;
      if (op === 'startsWith') return String(v).startsWith(x);
      if (op === 'contains') return String(v).includes(x);
      if (v === null || v === undefined) return false;
      if (op === 'gt') return compara(v, x) > 0;
      if (op === 'gte') return compara(v, x) >= 0;
      if (op === 'lt') return compara(v, x) < 0;
      if (op === 'lte') return compara(v, x) <= 0;
      throw new Error(`operador não simulado: ${op}`);
    });
  });
}

const PADROES: Record<string, () => Linha> = {
  pontoAuditoria: () => ({ status: 'aberto', descricao: '', baseLegal: '', origemRef: '', criadoPorPerfil: '', criadoEm: new Date(), atualizadoEm: new Date() }),
  eventoAuditoria: () => ({ quando: new Date(), texto: '', emNomeDe: '' }),
  apontamento: () => ({ status: 'para_analise', criadoEm: new Date() }),
};

export function bancoMemoria(inicial: Record<string, Linha[]>) {
  const tabelas: Record<string, Linha[]> = { ...inicial };
  let seq = 1000;
  const tabela = (n: string) => (tabelas[n] ??= []);
  const delegado = (nome: string) => {
    const buscar = (a: any = {}) => {
      let r = tabela(nome).filter((l) => bate(l, a.where));
      const ordens = (Array.isArray(a.orderBy) ? a.orderBy : a.orderBy ? [a.orderBy] : []).flatMap((o: any) => Object.entries(o));
      if (ordens.length) r = [...r].sort((x, y) => { for (const [k, d] of ordens as [string, string][]) { const c = compara(x[k], y[k]); if (c) return d === 'desc' ? -c : c; } return 0; });
      if (a.distinct) r = r.filter((l, i) => r.findIndex((m) => a.distinct.every((k: string) => m[k] === l[k])) === i);
      if (a.take) r = r.slice(0, a.take);
      if (a.include?.eventos) r = r.map((l) => ({ ...l, eventos: tabela('eventoAuditoria').filter((e) => e.pontoId === l.id) }));
      return r;
    };
    const agrega = (linhas: Linha[], a: any) => {
      const out: any = {};
      if (a._max) out._max = Object.fromEntries(Object.keys(a._max).map((k) => [k, linhas.reduce((m: any, l) => (l[k] != null && (m === null || compara(l[k], m) > 0) ? l[k] : m), null)]));
      if (a._sum) out._sum = Object.fromEntries(Object.keys(a._sum).map((k) => [k, linhas.reduce((s, l) => s + l[k], BigInt(0))]));
      return out;
    };
    return {
      findMany: async (a?: any) => buscar(a),
      findFirst: async (a?: any) => buscar(a)[0] ?? null,
      count: async (a?: any) => buscar(a).length,
      aggregate: async (a: any) => agrega(buscar(a), a),
      groupBy: async (a: any) => {
        const grupos = new Map<string, Linha[]>();
        for (const l of buscar({ where: a.where })) { const k = a.by.map((b: string) => l[b]).join('|'); grupos.set(k, [...(grupos.get(k) ?? []), l]); }
        return [...grupos.values()].map((ls) => ({ ...Object.fromEntries(a.by.map((b: string) => [b, ls[0][b]])), ...agrega(ls, a) }));
      },
      create: async ({ data }: any) => { const l = { id: ++seq, ...(PADROES[nome]?.() ?? {}), ...data }; tabela(nome).push(l); return l; },
      updateMany: async ({ where, data }: any) => { const r = tabela(nome).filter((l) => bate(l, where)); r.forEach((l) => Object.assign(l, data)); return { count: r.length }; },
      deleteMany: async ({ where }: any) => { const antes = tabela(nome).length; tabelas[nome] = tabela(nome).filter((l) => !bate(l, where)); return { count: antes - tabelas[nome].length }; },
      upsert: async ({ where, create, update }: any) => { const l = tabela(nome).find((x) => bate(x, where)); if (l) return Object.assign(l, update); const n = { quando: new Date(), ...create }; tabela(nome).push(n); return n; },
    };
  };
  const db = new Proxy({} as any, { get: (alvo, n: string) => (n === 'then' ? undefined : (alvo[n] ??= delegado(n))) });
  db.$transaction = async (f: (tx: unknown) => unknown) => f(db);
  return { db, tabelas };
}
