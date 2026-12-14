import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir", "proposicoes")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });
  await prisma.normaJuridica.deleteMany({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
