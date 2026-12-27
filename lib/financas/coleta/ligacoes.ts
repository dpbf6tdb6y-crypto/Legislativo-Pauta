import type { DbPrefeitura } from '@/lib/financas/db';

/** "PROCESSO Nº 0396/2025", "PREGÃO ELETRÔNICO 53/2025" -> número/ano sem zeros à esquerda. */
export function numerosCitados(descricao: string): { tipo: 'processo' | 'edital'; numero: string }[] {
  const t = descricao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const out: { tipo: 'processo' | 'edital'; numero: string }[] = [];
  for (const m of t.matchAll(/\b(PROCESSO|PROC|EDITAL|PREGAO|CONCORRENCIA)\b[A-Z\s.:º°-]{0,40}?(\d{1,5})\s*\/\s*(\d{4})\b/g))
    out.push({ tipo: m[1].startsWith('PROC') ? 'processo' : 'edital', numero: `${Number(m[2])}/${Number(m[3])}` });
  return out;
}

/**
 * Liga empenhos a contratos. O portal não traz essa ligação (o "processo" do
 * empenho vem 0/0), então ela é deduzida e o grau de certeza fica visível:
 *  - alta:  mesmo CNPJ + número/ano do contrato citado na descrição do empenho
 *  - alta:  mesmo CNPJ + processo ou edital citado na descrição, quando só um contrato do credor tem aquele número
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
  const empenhos = await db.empenho.findMany({ select: { id: true, credorDoc: true, data: true, contratoCitado: true, descricao: true } });
  const ligacoes: { prefeituraId: string; contratoId: number; empenhoId: number; certeza: string; motivo: string }[] = [];
  let alta = 0, media = 0, citadoSemCadastro = 0;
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
    if (e.contratoCitado) {
      const [n, a] = e.contratoCitado.split('/').map(Number);
      const c = doCredor.find((x) => Number(x.numero) === n && x.ano === a);
      if (c) {
        ligacoes.push({ prefeituraId, contratoId: c.id, empenhoId: e.id, certeza: 'alta', motivo: `descrição cita contrato ${e.contratoCitado} e CNPJ confere` });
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
    const vigentes = doCredor.filter((c) => c.inicio && c.fim && c.inicio <= e.data && e.data <= c.fim);
    if (vigentes.length === 1) {
      ligacoes.push({ prefeituraId, contratoId: vigentes[0].id, empenhoId: e.id, certeza: 'media', motivo: 'único contrato vigente do credor na data do empenho' });
      media++;
    }
  }
  await db.ligacaoContratoEmpenho.deleteMany({});
  for (let i = 0; i < ligacoes.length; i += 500) await db.ligacaoContratoEmpenho.createMany({ data: ligacoes.slice(i, i + 500) });
  return { empenhos: empenhos.length, alta, media, semLigacao: empenhos.length - alta - media, citadoSemCadastro };
}
