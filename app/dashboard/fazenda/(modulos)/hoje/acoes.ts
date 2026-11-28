'use server';
import { revalidatePath } from 'next/cache';
import { exigirAcaoUsuario, registrar } from '@/lib/financas/auth';
import { PERFIS } from '@/lib/financas/perfis';
import { desfazerCobranca, levarAoControlador, pedirExplicacao, type Autor } from '@/lib/compliance/operacoes';

async function contexto() {
  const { s, db } = await exigirAcaoUsuario('cobrar');
  const autor: Autor = { nome: s.nome, perfil: s.perfil, cargo: s.cargo ?? PERFIS[s.perfil]?.nome ?? s.perfil };
  return { s, db, autor };
}
function atualizar() {
  for (const r of ['hoje', 'resumo', 'auditoria', 'apontamentos']) revalidatePath(`/dashboard/fazenda/${r}`);
}
const txt = (f: FormData, k: string) => String(f.get(k) ?? '');

export async function acaoPedirExplicacao(f: FormData) {
  const { s, db, autor } = await contexto();
  const p = await pedirExplicacao(db, autor, new Date(), txt(f, 'chave'), txt(f, 'orgaoCod'));
  await registrar(s, 'alterar', 'Hoje', `pediu explicação: cobrança #${p.id}`);
  atualizar();
}

export async function acaoDesfazer(f: FormData) {
  const { s, db, autor } = await contexto();
  const id = Number(f.get('pontoId'));
  await desfazerCobranca(db, autor, id);
  await registrar(s, 'alterar', 'Hoje', `desfez a cobrança #${id}`);
  atualizar();
}

export async function acaoLevarAoControlador(f: FormData) {
  const { s, db, autor } = await contexto();
  const a = await levarAoControlador(db, s.prefeituraId, autor, new Date(), txt(f, 'chave'));
  await registrar(s, 'alterar', 'Hoje', `levou ao controlador: apontamento #${a.id}`);
  atualizar();
}
