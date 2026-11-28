'use server';
// Decisão, conclusão, validação, devolução e "Desfazer" de um problema do Compliance.
// A permissão é conferida aqui, no servidor, em cada uma.
import { revalidatePath } from 'next/cache';
import { exigirAcaoUsuario, registrar } from '@/lib/financas/auth';
import {
  concluirComoSecretaria, desfazerDecisao, devolverConclusao, informarConclusao, reabrirProblema, registrarDecisao, validarConclusao,
} from '@/lib/compliance/ciclo';

const txt = (f: FormData, k: string) => String(f.get(k) ?? '');
function atualizar() {
  // as telas do Compliance que mostram a fase
  revalidatePath('/dashboard/fazenda', 'layout');
}

export async function acaoDecidir(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('auditoria_gerir');
  await registrarDecisao(db, { nome: s.nome, perfil: s.perfil }, new Date(), txt(f, 'chave'), { texto: txt(f, 'texto'), orgaoCod: txt(f, 'orgaoCod'), prazo: txt(f, 'prazo') });
  await registrar(s, 'alterar', 'Problemas', `registrou decisão: ${txt(f, 'chave')}`);
  atualizar();
}

export async function acaoDesfazerDecisao(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('auditoria_gerir');
  await desfazerDecisao(db, s.nome, new Date(), txt(f, 'chave'));
  await registrar(s, 'alterar', 'Problemas', `desfez a decisão: ${txt(f, 'chave')}`);
  atualizar();
}

/** Quem audita registra a conclusão que a secretaria informou por fora do sistema. */
export async function acaoConclusaoInformada(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('auditoria_gerir');
  await informarConclusao(db, s.nome, new Date(), txt(f, 'chave'), txt(f, 'texto'), txt(f, 'emNomeDe'));
  await registrar(s, 'alterar', 'Problemas', `registrou a conclusão informada: ${txt(f, 'chave')}`);
  atualizar();
}

export async function acaoConcluirSecretaria(f: FormData) {
  // a secretaria vem do cadastro do usuário, nunca do formulário
  const { s, u, db } = await exigirAcaoUsuario('secretaria_responder');
  const pontoId = Number(f.get('pontoId'));
  await concluirComoSecretaria(db, u, new Date(), pontoId, txt(f, 'texto'));
  await registrar(s, 'alterar', 'Minha secretaria', `informou a conclusão do ponto #${pontoId}`);
  atualizar();
}

export async function acaoValidar(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('problema_validar');
  await validarConclusao(db, s.nome, new Date(), txt(f, 'chave'), txt(f, 'texto'));
  await registrar(s, 'alterar', 'Problemas', `validou a conclusão: ${txt(f, 'chave')}`);
  atualizar();
}

export async function acaoReabrir(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('auditoria_gerir');
  await reabrirProblema(db, s.nome, new Date(), txt(f, 'chave'), txt(f, 'texto'));
  await registrar(s, 'alterar', 'Problemas', `reabriu: ${txt(f, 'chave')}`);
  atualizar();
}

export async function acaoDevolver(f: FormData) {
  const { s, db } = await exigirAcaoUsuario('problema_validar');
  await devolverConclusao(db, s.nome, new Date(), txt(f, 'chave'), txt(f, 'texto'));
  await registrar(s, 'alterar', 'Problemas', `devolveu a conclusão: ${txt(f, 'chave')}`);
  atualizar();
}
