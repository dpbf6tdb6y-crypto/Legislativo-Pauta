import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const item = await prisma.segov.findUnique({ where: { id: params.id }, select: { assunto: true } });
  if (!item) return NextResponse.json({ error: "Proposição não encontrada" }, { status: 404 });
  return NextResponse.json(item);
}

// Grava o assunto (valor de Configurações > Tabelas auxiliares). Vazio limpa o campo.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { assunto } = await req.json();
  const nome = typeof assunto === "string" ? assunto.trim().slice(0, 120) : "";
  await prisma.segov.update({ where: { id: params.id }, data: { assunto: nome || null } });
  return NextResponse.json({ ok: true });
}
