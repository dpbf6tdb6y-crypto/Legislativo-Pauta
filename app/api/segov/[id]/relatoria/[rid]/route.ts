import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function PATCH(req: Request, { params }: { params: { id: string; rid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { destituidoEm, motivoFim } = await req.json();
  const data = destituidoEm ? new Date(destituidoEm) : new Date();
  if (Number.isNaN(data.getTime())) return NextResponse.json({ error: "Data inválida" }, { status: 400 });
  const item = await prisma.segovRelatoria.update({
    where: { id: params.rid },
    data: { destituidoEm: data, motivoFim: motivoFim || null },
  });
  return NextResponse.json(item);
}

export async function DELETE(_: Request, { params }: { params: { id: string; rid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir", "proposicoes")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });
  await prisma.segovRelatoria.delete({ where: { id: params.rid } });
  return NextResponse.json({ ok: true });
}
