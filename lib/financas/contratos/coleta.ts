// Coleta das fontes públicas novas. Cada fonte tem o seu registro (FonteColeta): se uma cair, as outras e a coleta principal seguem.
// Incremental: guarda até que data já leu e volta 3 dias, porque a fonte pode publicar com atraso. Repetir a coleta não duplica nada.
import type { DbPrefeitura } from '@/lib/financas/db';
import { baixarCadastro, lerSancoes, type Cadastro } from '@/lib/financas/conectores/cgu';
import { contratosPncp, documentosCompra, documentosContrato, documentosTermo, fundamentoCompra, itensCompra, partesCompra, termosPncp, type ContratoPncpC, type DocumentoC } from '@/lib/financas/conectores/pncp';
import { empresaPorCnpj } from '@/lib/financas/conectores/receita';
import { lerPublico, type OpcoesHttp } from '@/lib/financas/conectores/publico';
import { extrairCampos, lerPdf } from './documentos';
import { emLotes } from './dados';
import { docVisivel } from './texto';
import { CNPJ_MUNICIPIO } from './fontes';
import { diferencas, registrarMudancas, type Mudanca } from './historico';

export { CNPJ_MUNICIPIO };
const DIA = 86400000;
const PRIMEIRO_DIA = new Date('2021-08-01T00:00:00Z'); // o PNCP começou em agosto de 2021

export interface OpcoesFontes {
  log?: (m: string) => void; http?: OpcoesHttp; hoje?: Date; pasta?: string;
  /** Por noite: contratos com detalhes lidos e documentos baixados. O resto fica para a noite seguinte. */
  maxDetalhes?: number; maxDocumentos?: number; maxEmpresas?: number; so?: string[];
}

export function numeroContrato(numero: string, ano: number): string {
  const m = /(\d{1,6})\s*[\/-]\s*(\d{4})/.exec(numero);
  if (m) return `${Number(m[1])}/${m[2]}`;
  const n = /^\D*0*(\d{1,6})\D*$/.exec(numero.trim());
  return n ? `${n[1]}/${ano}` : '';
}

const mesmoDia = (a: Date | null, b: Date | null) => !!a && !!b && a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10); // o portal grava ao meio-dia
type Portal = { id: number; numero: string; ano: number; fornecedorDoc: string; valorInicial: bigint; assinatura: Date | null };
type DoPncp = { numero: string; ano: number; fornecedorDoc: string; valorInicial: bigint; assinatura: Date | null };
/** O mesmo contrato nas duas fontes? Exige CNPJ e mais uma prova; na dúvida, não relaciona. */
export function relacionar(p: DoPncp, doFornecedor: Portal[]): { contratoId: number | null; motivo: string } {
  const n = numeroContrato(p.numero, p.ano);
  const porNumero = n ? doFornecedor.filter((c) => `${Number(c.numero)}/${c.ano}` === n) : [];
  if (porNumero.length === 1) return { contratoId: porNumero[0].id, motivo: `CNPJ e número ${n} iguais` };
  const mesmo = p.assinatura && p.valorInicial > 0n ? doFornecedor.filter((c) => c.valorInicial === p.valorInicial && mesmoDia(c.assinatura, p.assinatura)) : [];
  if (!porNumero.length && mesmo.length === 1) return { contratoId: mesmo[0].id, motivo: 'CNPJ, valor inicial e data de assinatura iguais' };
  return { contratoId: null, motivo: !doFornecedor.length ? 'nenhum contrato deste fornecedor no portal' : porNumero.length > 1 || mesmo.length > 1 ? 'mais de um contrato possível' : 'número não localizado no portal para este fornecedor' };
}

const CAMPOS_PNCP: Record<string, string> = { valorGlobal: 'valor global', valorInicial: 'valor inicial', inicio: 'início da vigência', fim: 'fim da vigência', objeto: 'objeto', fornecedorDoc: 'CNPJ do fornecedor' };

async function etapa(db: DbPrefeitura, fonte: string, op: OpcoesFontes, fn: (dadosAte: Date | null) => Promise<{ dadosAte?: Date | null; resumo: object }>) {
  if (op.so && !op.so.includes(fonte)) return null;
  const antes = await db.fonteColeta.findFirst({ where: { fonte } }), agora = op.hoje ?? new Date();
  if (!antes) await db.fonteColeta.createMany({ data: [{ prefeituraId: '', fonte }], skipDuplicates: true });
  try {
    const r = await fn(antes?.dadosAte ?? null);
    await db.fonteColeta.updateMany({ where: { fonte }, data: { ultimaTentativa: agora, ultimoSucesso: agora, falhasSeguidas: 0, erro: '', resumo: JSON.stringify(r.resumo), ...(r.dadosAte ? { dadosAte: r.dadosAte } : {}) } });
    op.log?.(`${fonte}: ${JSON.stringify(r.resumo)}`);
    return r.resumo;
  } catch (e: any) {
    const erro = String(e?.message ?? e).slice(0, 500);
    await db.fonteColeta.updateMany({ where: { fonte }, data: { ultimaTentativa: agora, falhasSeguidas: { increment: 1 }, erro } });
    op.log?.(`AVISO ${fonte}: ${erro}`);
    return { falhou: erro };
  }
}

async function gravarContratos(db: DbPrefeitura, prefeituraId: string, lista: ContratoPncpC[], coletaId: number | null, primeira: boolean) {
  const antes = new Map((await emLotes(lista.map((c) => c.numeroControle), (ids) => db.contratoPncp.findMany({ where: { numeroControle: { in: ids } } }))).map((c) => [c.numeroControle, c]));
  const ms: Mudanca[] = [];
  for (const c of lista) {
    const a = antes.get(c.numeroControle);
    const base = { entidade: 'pncp', entidadeId: c.numeroControle, contratoId: a?.contratoId ?? null, evidencia: `PNCP ${c.numeroControle}` };
    if (a) {
      for (const d of diferencas(a, c, CAMPOS_PNCP)) ms.push({ ...base, tipo: 'alterado', ...d });
      await db.contratoPncp.updateMany({ where: { id: a.id }, data: { ...c, coletadoEm: new Date() } });
    } else {
      await db.contratoPncp.create({ data: { ...c, prefeituraId } });
      if (!primeira) ms.push({ ...base, tipo: 'novo', novo: `${c.numero} · ${c.fornecedorNome}` });
    }
  }
  await registrarMudancas(db, 'pncp', coletaId, ms);
  return ms.length;
}

export async function relacionarPncp(db: DbPrefeitura) {
  const [ps, cs] = await Promise.all([db.contratoPncp.findMany(), db.contrato.findMany({ select: { id: true, numero: true, ano: true, fornecedorDoc: true, valorInicial: true, assinatura: true } })]);
  const porDoc = new Map<string, Portal[]>();
  // o CPF do PNCP é guardado mascarado: a comparação de pessoa física usa a mesma máscara, e ainda exige número ou valor e data
  for (const c of cs) if (c.fornecedorDoc) { const k = docVisivel(c.fornecedorDoc); porDoc.set(k, [...(porDoc.get(k) ?? []), c]); }
  // empenho publicado como contrato não disputa o lugar do contrato
  const r = ps.map((p) => ({ p, ...(/EMPENHO/i.test(p.tipo) ? { contratoId: null, motivo: 'publicado no PNCP como empenho' } : relacionar(p, porDoc.get(p.fornecedorDoc) ?? [])) }));
  const usos = new Map<number, number>();
  for (const x of r) if (x.contratoId) usos.set(x.contratoId, (usos.get(x.contratoId) ?? 0) + 1);
  let confirmados = 0;
  for (const x of r) {
    const unico = x.contratoId !== null && usos.get(x.contratoId) === 1;
    const dados = { contratoId: unico ? x.contratoId : null, vinculo: unico ? 'confirmado' : 'nao_confirmado', vinculoMotivo: x.contratoId !== null && !unico ? 'dois registros do PNCP para o mesmo contrato' : x.motivo };
    if (unico) confirmados++;
    if (dados.contratoId !== x.p.contratoId || dados.vinculo !== x.p.vinculo || dados.vinculoMotivo !== x.p.vinculoMotivo) await db.contratoPncp.updateMany({ where: { id: x.p.id }, data: dados });
    if (dados.contratoId !== x.p.contratoId) await db.documentoPublico.updateMany({ where: { contratoPncpId: x.p.id }, data: { contratoId: dados.contratoId } });
  }
  return { confirmados, naoConfirmados: r.length - confirmados };
}

async function detalhes(db: DbPrefeitura, prefeituraId: string, op: OpcoesFontes, coletaId: number | null) {
  const pend = (await db.contratoPncp.findMany({ orderBy: { atualizadoNaFonte: 'desc' } })).filter((p) => !p.detalhesLidosDe || (p.atualizadoNaFonte && p.atualizadoNaFonte > p.detalhesLidosDe));
  // primeiro os relacionados a um contrato do portal
  pend.sort((a, b) => Number(b.contratoId !== null) - Number(a.contratoId !== null));
  const vez = pend.slice(0, op.maxDetalhes ?? 150);
  const jaTemItens = new Set((await db.itemContratacao.findMany({ distinct: ['numeroCompra'], select: { numeroCompra: true } })).map((i) => i.numeroCompra)), comprasDaVez = new Set<string>();
  let termos = 0, docs = 0, itens = 0, falhas = 0, seguidas = 0;
  for (const p of vez) {
    try {
      const ts = await termosPncp(p, op.http), ms: Mudanca[] = [];
      const listados: DocumentoC[] = await documentosContrato(p, op.http);
      for (const t of ts) {
        const { sequencial, ...dados } = t, origemRef = `${p.numeroControle}:${sequencial}`;
        const a = await db.termoContrato.findFirst({ where: { fonte: 'pncp', origemRef } });
        if (a) await db.termoContrato.updateMany({ where: { id: a.id }, data: { ...dados, coletadoEm: new Date() } });
        else {
          await db.termoContrato.create({ data: { prefeituraId, fonte: 'pncp', origemRef, contratoPncpId: p.id, ...dados } });
          if (p.detalhesLidosDe) ms.push({ entidade: 'termo', entidadeId: origemRef, contratoId: p.contratoId, tipo: 'novo', novo: `Termo ${t.numero} (${t.tipo})`, evidencia: `PNCP ${origemRef}` });
          termos++;
        }
        listados.push(...(await documentosTermo(p, sequencial, op.http)));
      }
      const compra = partesCompra(p.numeroCompra);
      if (compra && !p.fundamento) {
        const fundamento = await fundamentoCompra(compra, op.http).catch(() => ''); // sem ele, o resto do detalhe ainda vale
        if (fundamento) await db.contratoPncp.updateMany({ where: { numeroCompra: p.numeroCompra }, data: { fundamento } });
      }
      if (compra && !comprasDaVez.has(p.numeroCompra)) {
        comprasDaVez.add(p.numeroCompra);
        if (!jaTemItens.has(p.numeroCompra)) {
          const is = await itensCompra(compra, op.http);
          await db.itemContratacao.createMany({ data: is.map((i) => ({ prefeituraId, numeroCompra: p.numeroCompra, ...i })), skipDuplicates: true });
          itens += is.length;
        }
        listados.push(...(await documentosCompra(compra, op.http)));
      }
      const conhecidos = new Set((await db.documentoPublico.findMany({ where: { url: { in: listados.map((d) => d.url) } }, select: { url: true } })).map((d) => d.url));
      const novos = [...new Map(listados.map((d) => [d.url, d])).values()].filter((d) => !conhecidos.has(d.url));
      await db.documentoPublico.createMany({ data: novos.map((d) => ({ prefeituraId, fonte: 'pncp', contratoId: p.contratoId, contratoPncpId: p.id, ...d })), skipDuplicates: true });
      if (p.detalhesLidosDe) for (const d of novos) ms.push({ entidade: 'documento', entidadeId: d.url, contratoId: p.contratoId, tipo: 'novo', novo: d.titulo || d.tipo, evidencia: d.url });
      docs += novos.length;
      await registrarMudancas(db, 'pncp', coletaId, ms);
      await db.contratoPncp.updateMany({ where: { id: p.id }, data: { detalhesLidosDe: p.atualizadoNaFonte ?? new Date() } });
      seguidas = 0;
    } catch (e: any) {
      falhas++; seguidas++;
      op.log?.(`AVISO detalhes ${p.numeroControle}: ${e?.message ?? e}`);
      if (seguidas >= 5) throw new Error(`5 falhas seguidas, a última: ${e?.message ?? e}`); // a fonte caiu: para e tenta amanhã
    }
  }
  return { lidos: vez.length - falhas, falhas, faltam: pend.length - vez.length + falhas, termos, documentos: docs, itens };
}

async function documentos(db: DbPrefeitura, op: OpcoesFontes) {
  const pend = await db.documentoPublico.findMany({ where: { situacao: { in: ['listado', 'falha'] }, tentativas: { lt: 3 }, fonte: 'pncp' }, orderBy: [{ tentativas: 'asc' }, { contratoId: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }], select: { id: true, url: true, tentativas: true } });
  const vez = pend.slice(0, op.maxDocumentos ?? 100);
  let lidos = 0, semTexto = 0, falhas = 0;
  for (const d of vez) {
    try {
      const r = await lerPublico(d.url, op.http);
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      const l = await lerPdf(r.bruto);
      await db.documentoPublico.updateMany({ where: { id: d.id }, data: { situacao: l.situacao, erro: l.erro, tentativas: d.tentativas + 1, baixadoEm: new Date(), sha256: l.sha256, bytes: l.bytes, metodo: l.metodo, confianca: l.confianca, paginas: JSON.stringify(l.paginas).replaceAll('\\u0000', ''), extracao: JSON.stringify(l.confianca ? extrairCampos(l.paginas, l.confianca) : []) } });
      if (l.situacao === 'lido') lidos++; else semTexto++;
    } catch (e: any) {
      falhas++;
      await db.documentoPublico.updateMany({ where: { id: d.id }, data: { situacao: 'falha', erro: String(e?.message ?? e).slice(0, 300), tentativas: d.tentativas + 1 } });
    }
  }
  if (vez.length && falhas === vez.length) throw new Error('nenhum documento pôde ser baixado');
  return { lidos, semTexto, falhas, faltam: pend.length - lidos - semTexto };
}

/** Cadastro do CNPJ de quem tem contrato. Relê a cada 180 dias. */
async function empresas(db: DbPrefeitura, prefeituraId: string, op: OpcoesFontes, hoje: Date) {
  const cnpjs = [...new Set((await db.contrato.findMany({ select: { fornecedorDoc: true }, orderBy: { ano: 'desc' } })).map((c) => c.fornecedorDoc).filter((d) => /^\d{14}$/.test(d)))];
  const lidas = new Map((await db.empresaFornecedor.findMany({ select: { cnpj: true, coletadoEm: true } })).map((e) => [e.cnpj, e.coletadoEm]));
  const pend = cnpjs.filter((c) => !lidas.has(c) || hoje.getTime() - lidas.get(c)!.getTime() > 180 * DIA);
  let feitas = 0, falhas = 0, seguidas = 0;
  for (const cnpj of pend.slice(0, op.maxEmpresas ?? 200)) {
    try {
      const { cnpj: _, ...e } = (await empresaPorCnpj(cnpj, op.http)) ?? { cnpj, situacao: 'não encontrada na base pública' };
      await db.empresaFornecedor.upsert({ where: { prefeituraId_cnpj: { prefeituraId, cnpj } }, create: { prefeituraId, cnpj, ...e, coletadoEm: hoje }, update: { ...e, coletadoEm: hoje } });
      feitas++; seguidas = 0;
    } catch (e: any) {
      falhas++;
      if (++seguidas >= 5) throw new Error(`5 falhas seguidas, a última: ${e?.message ?? e}`);
    }
  }
  return { empresas: cnpjs.length, lidas: feitas, falhas, faltam: pend.length - feitas };
}

export async function coletarFontesPublicas(db: DbPrefeitura, prefeituraId: string, coletaId: number | null, op: OpcoesFontes = {}) {
  const hoje = op.hoje ?? new Date(), out: Record<string, object | null> = {};
  const cnpj = CNPJ_MUNICIPIO[prefeituraId];
  if (cnpj) {
    out.pncp = await etapa(db, 'pncp', op, async (ate) => {
      let vistos = 0, mudancas = 0;
      const primeira = !ate;
      for (let de = ate ? new Date(ate.getTime() - 3 * DIA) : PRIMEIRO_DIA; de <= hoje; de = new Date(de.getTime() + 365 * DIA)) {
        const l = await contratosPncp(cnpj, de, new Date(Math.min(de.getTime() + 364 * DIA, hoje.getTime())), primeira ? 'publicacao' : 'atualizacao', op.http);
        vistos += l.length;
        mudancas += await gravarContratos(db, prefeituraId, l, coletaId, primeira);
      }
      return { dadosAte: hoje, resumo: { vistos, mudancas, total: await db.contratoPncp.count() } };
    });
    // sempre: um contrato novo no portal pode casar com um que já estava no PNCP
    out.vinculos = await relacionarPncp(db);
    out.pncp_detalhes = await etapa(db, 'pncp_detalhes', op, async () => ({ resumo: await detalhes(db, prefeituraId, op, coletaId) }));
    out.documentos = await etapa(db, 'documentos', op, async () => ({ resumo: await documentos(db, op) }));
  }
  out.sancoes = await etapa(db, 'sancoes', op, async () => {
    const docs = new Set((await db.contrato.findMany({ distinct: ['fornecedorDoc'], select: { fornecedorDoc: true } })).map((c) => c.fornecedorDoc).filter((d) => /^\d{14}$/.test(d)));
    const resumo: Record<string, number> = { fornecedores: docs.size };
    const referencias: number[] = [];
    for (const cadastro of ['CEIS', 'CNEP'] as Cadastro[]) {
      const { csv, referencia } = await baixarCadastro(cadastro, hoje, op.http);
      const { total, achadas } = lerSancoes(csv, cadastro, docs);
      if (total < 100) throw new Error(`${cadastro}: arquivo com só ${total} registros`); // arquivo cortado não pode "limpar" sanções
      for (const s of achadas) {
        const chave = { cadastro, codigo: s.codigo, documento: s.documento };
        const r = await db.sancaoFornecedor.updateMany({ where: chave, data: { ...s, coletadoEm: new Date(), sumiuEm: null } });
        if (!r.count) await db.sancaoFornecedor.create({ data: { prefeituraId, ...s } });
      }
      const vivas = new Set(achadas.map((s) => `${s.codigo}|${s.documento}`));
      const saiu = (await db.sancaoFornecedor.findMany({ where: { cadastro, sumiuEm: null } })).filter((s) => !vivas.has(`${s.codigo}|${s.documento}`));
      if (saiu.length) await db.sancaoFornecedor.updateMany({ where: { id: { in: saiu.map((s) => s.id) } }, data: { sumiuEm: hoje } });
      resumo[cadastro] = achadas.length; resumo[`${cadastro}_total`] = total;
      referencias.push(referencia.getTime());
    }
    return { dadosAte: new Date(Math.min(...referencias)), resumo };
  });
  out.empresas = await etapa(db, 'empresas', op, async () => ({ resumo: await empresas(db, prefeituraId, op, hoje) }));
  return out;
}
