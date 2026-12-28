'use server';
// Decisões humanas da inteligência de contratos: controlador ou jurídico. Toda decisão fica no registro de acessos e no histórico.
import { revalidatePath } from 'next/cache';
import { exigirAcaoUsuario, registrar } from '@/lib/financas/auth';
import { chaveLigada } from '@/lib/financas/chaves';
import { ligarContratosEmpenhos } from '@/lib/financas/coleta/ligacoes';
import { registrarMudancas } from '@/lib/financas/contratos/historico';

async function comecar(form: FormData, minimo = 15) {
  const { s, db } = await exigirAcaoUsuario('apontamentos_classificar');
  if (!(await chaveLigada(s.prefeituraId, 'inteligencia_contratos'))) throw new Error('Módulo desligado');
  const texto = String(form.get('texto') ?? '').trim().slice(0, 1000);
  if (texto.length < minimo) throw new Error(`Explique em pelo menos ${minimo} letras`);
  return { s, db, texto };
}

/** Confirma ou recusa a ligação de um empenho com o contrato. Vale mais que a dedução automática. */
export async function decidirVinculo(form: FormData) {
  const { s, db, texto } = await comecar(form);
  const contratoId = Number(form.get('contratoId')), empenhoId = Number(form.get('empenhoId')), decisao = String(form.get('decisao'));
  if (!['confirmado', 'recusado'].includes(decisao)) throw new Error('decisão inválida');
  const [c, e] = await Promise.all([db.contrato.findFirst({ where: { id: contratoId } }), db.empenho.findFirst({ where: { id: empenhoId } })]);
  if (!c || !e) throw new Error('Contrato ou empenho não encontrado');
  if (decisao === 'confirmado') {
    if (c.fornecedorDoc !== e.credorDoc) throw new Error('O credor do empenho não é o fornecedor do contrato');
    const outro = await db.vinculoDecisao.findFirst({ where: { empenhoId, decisao, contratoId: { not: contratoId } } });
    if (outro) throw new Error('Este empenho já foi confirmado em outro contrato. Recuse aquele vínculo primeiro.');
  }
  const antes = await db.vinculoDecisao.findFirst({ where: { contratoId, empenhoId } });
  const dados = { decisao, motivo: texto, por: s.nome, quando: new Date() };
  await db.vinculoDecisao.upsert({ where: { prefeituraId_contratoId_empenhoId: { prefeituraId: s.prefeituraId, contratoId, empenhoId } }, create: { prefeituraId: s.prefeituraId, contratoId, empenhoId, ...dados }, update: dados });
  await registrarMudancas(db, 'pessoa', null, [{ entidade: 'vinculo', entidadeId: `${contratoId}|${empenhoId}`, contratoId, tipo: antes ? 'alterado' : 'novo', campo: `vínculo com o empenho ${e.numero}`, anterior: antes?.decisao ?? '', novo: decisao, evidencia: `${texto} (${s.nome})` }]);
  await ligarContratosEmpenhos(db, s.prefeituraId);
  await registrar(s, 'alterar', 'Contratos', `empenho ${e.numero} ${decisao} no contrato ${c.numero}/${c.ano}`);
  revalidatePath('/dashboard/fazenda/contratos', 'layout');
}

/** Conclusão sobre um par de contratos parecidos. "Justificável" só existe por aqui, com o documento citado. */
export async function revisarSemelhanca(form: FormData) {
  const { s, db, texto } = await comecar(form);
  const id = Number(form.get('id')), revisao = String(form.get('revisao'));
  if (!['justificavel', 'mantida'].includes(revisao)) throw new Error('revisão inválida');
  const antes = await db.semelhancaContrato.findFirst({ where: { id } });
  if (!antes) throw new Error('Par não encontrado');
  await db.semelhancaContrato.updateMany({ where: { id }, data: { revisao, revisaoTexto: texto, revisaoPor: s.nome, revisaoEm: new Date() } });
  await registrarMudancas(db, 'pessoa', null, [antes.contratoAId, antes.contratoBId].map((contratoId) => ({ entidade: 'semelhanca', entidadeId: String(id), contratoId, tipo: 'alterado' as const, campo: 'revisão de contratos semelhantes', anterior: antes.revisao, novo: revisao, evidencia: `${texto} (${s.nome})` })));
  await registrar(s, 'alterar', 'Contratos semelhantes', `par #${id} → ${revisao}`);
  revalidatePath('/dashboard/fazenda/contratos', 'layout');
}

/** Uma pessoa conferiu a leitura automática do documento. */
export async function conferirDocumento(form: FormData) {
  const { s, db } = await comecar(form, 0);
  const id = Number(form.get('id'));
  const r = await db.documentoPublico.updateMany({ where: { id, fonte: 'pncp' }, data: { conferidoPor: s.nome, conferidoEm: new Date() } });
  if (r.count !== 1) throw new Error('Documento não encontrado');
  await registrar(s, 'alterar', 'Contratos: documentos', `leitura do documento #${id} conferida`);
  revalidatePath('/dashboard/fazenda/contratos', 'layout');
}

/** Só uma pessoa, com o processo na mão, pode registrar que o documento comprovadamente não existe (ou voltar atrás). */
export async function registrarDocumento(form: FormData) {
  const { s, db, texto } = await comecar(form);
  const contratoId = Number(form.get('contratoId')), item = String(form.get('item')).slice(0, 100), situacao = String(form.get('situacao'));
  if (!['inexistente', 'desfeito'].includes(situacao)) throw new Error('situação inválida');
  if (!(await db.contrato.findFirst({ where: { id: contratoId } }))) throw new Error('Contrato não encontrado');
  const url = `verificacao:${contratoId}:${item}`, dados = { situacao, erro: texto, conferidoPor: s.nome, conferidoEm: new Date() };
  await db.documentoPublico.upsert({ where: { prefeituraId_url: { prefeituraId: s.prefeituraId, url } }, create: { prefeituraId: s.prefeituraId, fonte: 'verificacao', url, titulo: item, contratoId, ...dados }, update: dados });
  await registrarMudancas(db, 'pessoa', null, [{ entidade: 'documento', entidadeId: url, contratoId, tipo: 'alterado', campo: item, novo: situacao === 'inexistente' ? 'comprovadamente inexistente' : 'registro desfeito', evidencia: `${texto} (${s.nome})` }]);
  await registrar(s, 'alterar', 'Contratos: documentos', `contrato id=${contratoId}, ${item}: ${situacao}`);
  revalidatePath('/dashboard/fazenda/contratos', 'layout');
}
