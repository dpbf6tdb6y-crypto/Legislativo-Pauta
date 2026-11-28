'use server';
import { revalidatePath } from 'next/cache';
import { exigirAcaoUsuario, registrar } from '@/lib/financas/auth';
import { comprovarCaixa, criarPrazoTribunal, excluirPrazoTribunal, salvarParametros, salvarSecretariasDosAssuntos } from '@/lib/compliance/operacoes';

// só o controlador (mesma permissão de quem aprova as regras)
const contexto = () => exigirAcaoUsuario('regras_aprovar');
const txt = (f: FormData) => (k: string) => String(f.get(k) ?? '');
function atualizar() {
  for (const r of ['parametros', 'hoje', 'resumo', 'limites']) revalidatePath(`/dashboard/fazenda/${r}`);
}

export async function acaoSalvarFaixas(f: FormData) {
  const { s, db } = await contexto();
  await salvarParametros(db, s.prefeituraId, s.nome, txt(f));
  await registrar(s, 'alterar', 'Parâmetros', 'faixas do semáforo e prazos de cobrança');
  atualizar();
}

export async function acaoSalvarSecretarias(f: FormData) {
  const { s, db } = await contexto();
  await salvarSecretariasDosAssuntos(db, s.prefeituraId, s.nome, txt(f));
  await registrar(s, 'alterar', 'Parâmetros', 'secretaria que responde por cada assunto');
  atualizar();
}

export async function acaoCriarPrazo(f: FormData) {
  const { s, db } = await contexto();
  const c = txt(f);
  await criarPrazoTribunal(db, s.prefeituraId, s.nome, { data: c('data'), titulo: c('titulo'), detalhe: c('detalhe'), baseLegal: c('baseLegal') });
  await registrar(s, 'alterar', 'Parâmetros', `prazo do Tribunal: ${c('titulo')} em ${c('data')}`);
  atualizar();
}

export async function acaoExcluirPrazo(f: FormData) {
  const { s, db } = await contexto();
  const id = Number(f.get('id'));
  await excluirPrazoTribunal(db, id);
  await registrar(s, 'alterar', 'Parâmetros', `excluiu o prazo do Tribunal #${id}`);
  atualizar();
}

export async function acaoComprovarCaixa(f: FormData) {
  const { s, db } = await contexto();
  const c = txt(f);
  await comprovarCaixa(db, s.prefeituraId, s.nome, new Date(), c('justificativa'), c('assinatura'));
  await registrar(s, 'alterar', 'Parâmetros', `comprovou o caixa por fonte (${c('assinatura')})`);
  atualizar();
}
