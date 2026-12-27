import type { DbPrefeitura } from '@/lib/financas/db';
import { normalizar } from '@/lib/financas/contratos/texto';

/** "PROCESSO Nº 0396/2025", "PREGÃO ELETRÔNICO 53/2025" -> número/ano sem zeros à esquerda. */
export function numerosCitados(descricao: string): { tipo: 'processo' | 'edital'; numero: string }[] {
  const t = descricao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const out: { tipo: 'processo' | 'edital'; numero: string }[] = [];
  for (const m of t.matchAll(/\b(PROCESSO|PROC|EDITAL|PREGAO|CONCORRENCIA)\b[A-Z\s.:º°-]{0,40}?(\d{1,5})\s*\/\s*(\d{4})\b/g))
    out.push({ tipo: m[1].startsWith('PROC') ? 'processo' : 'edital', numero: `${Number(m[2])}/${Number(m[3])}` });
  return out;
}

const chaveDespesa = (doc: string, texto: string) => `${doc}|${normalizar(texto)}`;
type Despesa = { contratoId: number; data: Date; valor: bigint };
/** Contratos do credor cuja página lista esta despesa. Só devolve quando sobra um contrato. */
export function pelaDespesaDoContrato(e: { data: Date; valor: bigint; descricao: string }, mesmoTexto: Despesa[]): { contratoId: number; certeza: 'alta' | 'media' } | null {
  const unico = (ds: Despesa[]) => { const ids = new Set(ds.map((d) => d.contratoId)); return ids.size === 1 ? [...ids][0] : null; };
  const dia = (d: Date) => d.toISOString().slice(0, 10);
  const mesmoValor = mesmoTexto.filter((d) => d.valor === e.valor), mesmoDia = mesmoValor.filter((d) => dia(d.data) === dia(e.data));
  const certo = unico(mesmoDia);
  if (certo !== null) return { contratoId: certo, certeza: 'alta' };
  if (mesmoDia.length || normalizar(e.descricao).length < 40) return null; // dois contratos com a mesma despesa, ou texto curto demais para provar
  const provavel = unico(mesmoValor.length ? mesmoValor : mesmoTexto);
  return provavel === null ? null : { contratoId: provavel, certeza: 'media' };
}

/**
 * Liga empenhos a contratos. O portal não traz essa ligação (o "processo" do
 * empenho vem 0/0), então ela é deduzida e o grau de certeza fica visível:
 *  - alta:  a página do contrato lista uma despesa com a data, o valor e o texto do empenho, e só um contrato do credor a lista
 *  - alta:  mesmo CNPJ + número/ano do contrato citado na descrição do empenho
 *  - alta:  número/ano do contrato citado, assinado por outra filial da mesma empresa (mesma raiz do CNPJ)
 *  - alta:  mesmo CNPJ + processo ou edital citado na descrição, quando só um contrato do credor tem aquele número
 *  - media: só o texto (longo) da despesa coincide, num único contrato do credor
 *  - media: mesmo CNPJ + um único contrato desse credor vigente na data do empenho
 * A decisão de uma pessoa (confirmar ou recusar o vínculo) vale mais que a dedução.
 */
export async function ligarContratosEmpenhos(db: DbPrefeitura, prefeituraId: string) {
  const contratos = await db.contrato.findMany({
    select: { id: true, numero: true, ano: true, inicio: true, fim: true, fornecedorDoc: true, processo: true, edital: true },
  });
  const porDoc = new Map<string, typeof contratos>();
  for (const c of contratos) {
    if (!c.fornecedorDoc) continue;
    porDoc.set(c.fornecedorDoc, [...(porDoc.get(c.fornecedorDoc) ?? []), c]);
  }
  const porRaiz = new Map<string, typeof contratos>(); // filiais têm os mesmos 8 primeiros números do CNPJ
  for (const c of contratos) if (/^\d{14}$/.test(c.fornecedorDoc)) porRaiz.set(c.fornecedorDoc.slice(0, 8), [...(porRaiz.get(c.fornecedorDoc.slice(0, 8)) ?? []), c]);
  const empenhos = await db.empenho.findMany({ select: { id: true, credorDoc: true, data: true, valor: true, contratoCitado: true, descricao: true } });
  const ligacoes: { prefeituraId: string; contratoId: number; empenhoId: number; certeza: string; motivo: string }[] = [];
  let alta = 0, media = 0, citadoSemCadastro = 0, pelaPagina = 0;
  const docDe = new Map(contratos.map((c) => [c.id, c.fornecedorDoc]));
  const despesas = new Map<string, Despesa[]>();
  for (const d of await db.dotacaoContrato.findMany({ select: { contratoId: true, data: true, valor: true, descricao: true } })) {
    const doc = docDe.get(d.contratoId);
    if (!doc) continue;
    const k = chaveDespesa(doc, d.descricao), l = despesas.get(k);
    if (l) l.push(d); else despesas.set(k, [d]);
  }
  const decisoes = await db.vinculoDecisao.findMany();
  const recusados = new Set(decisoes.filter((d) => d.decisao === 'recusado').map((d) => `${d.contratoId}|${d.empenhoId}`));
  const confirmados = new Map(decisoes.filter((d) => d.decisao === 'confirmado').map((d) => [d.empenhoId, d]));
  const idsContratos = new Set(contratos.map((c) => c.id));
  for (const e of empenhos) {
    const humano = confirmados.get(e.id);
    if (humano && idsContratos.has(humano.contratoId)) {
      ligacoes.push({ prefeituraId, contratoId: humano.contratoId, empenhoId: e.id, certeza: 'alta', motivo: `confirmado por ${humano.por}` });
      alta++;
      continue;
    }
    const doCredor = (porDoc.get(e.credorDoc) ?? []).filter((c) => !recusados.has(`${c.id}|${e.id}`));
    const pagina = doCredor.length ? pelaDespesaDoContrato(e, (despesas.get(chaveDespesa(e.credorDoc, e.descricao)) ?? []).filter((d) => !recusados.has(`${d.contratoId}|${e.id}`))) : null;
    if (pagina?.certeza === 'alta') {
      ligacoes.push({ prefeituraId, contratoId: pagina.contratoId, empenhoId: e.id, certeza: 'alta', motivo: 'a página do contrato no portal lista esta despesa: mesma data, valor e texto' });
      alta++; pelaPagina++;
      continue;
    }
    if (e.contratoCitado) {
      const [n, a] = e.contratoCitado.split('/').map(Number);
      const c = doCredor.find((x) => Number(x.numero) === n && x.ano === a);
      if (c) {
        ligacoes.push({ prefeituraId, contratoId: c.id, empenhoId: e.id, certeza: 'alta', motivo: `descrição cita contrato ${e.contratoCitado} e CNPJ confere` });
        alta++;
        continue;
      }
      const filial = /^\d{14}$/.test(e.credorDoc) ? (porRaiz.get(e.credorDoc.slice(0, 8)) ?? []).filter((x) => Number(x.numero) === n && x.ano === a && !recusados.has(`${x.id}|${e.id}`)) : [];
      if (filial.length === 1) {
        ligacoes.push({ prefeituraId, contratoId: filial[0].id, empenhoId: e.id, certeza: 'alta', motivo: `descrição cita contrato ${e.contratoCitado}, de outra filial da mesma empresa` });
        alta++;
        continue;
      }
      citadoSemCadastro++;
    }
    const citados = e.contratoCitado ? [] : numerosCitados(e.descricao);
    const pelaOrigem = doCredor.filter((c) => citados.some((n) => (n.tipo === 'processo' ? c.processo : c.edital).split('/').map(Number).join('/') === n.numero));
    if (pelaOrigem.length === 1) {
      ligacoes.push({ prefeituraId, contratoId: pelaOrigem[0].id, empenhoId: e.id, certeza: 'alta', motivo: `descrição cita ${citados.map((n) => `${n.tipo} ${n.numero}`).join(' e ')}, só deste contrato do credor` });
      alta++;
      continue;
    }
    if (pagina) {
      ligacoes.push({ prefeituraId, contratoId: pagina.contratoId, empenhoId: e.id, certeza: 'media', motivo: 'a página do contrato no portal lista uma despesa com o mesmo texto, mas data ou valor diferente' });
      media++;
      continue;
    }
    const vigentes = doCredor.filter((c) => c.inicio && c.fim && c.inicio <= e.data && e.data <= c.fim);
    if (vigentes.length === 1) {
      ligacoes.push({ prefeituraId, contratoId: vigentes[0].id, empenhoId: e.id, certeza: 'media', motivo: 'único contrato vigente do credor na data do empenho' });
      media++;
    }
  }
  await db.ligacaoContratoEmpenho.deleteMany({});
  for (let i = 0; i < ligacoes.length; i += 500) await db.ligacaoContratoEmpenho.createMany({ data: ligacoes.slice(i, i + 500) });
  return { empenhos: empenhos.length, alta, pelaPagina, media, semLigacao: empenhos.length - alta - media, citadoSemCadastro };
}
