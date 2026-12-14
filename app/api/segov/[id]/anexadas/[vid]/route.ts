import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function DELETE(_: Request, { params }: { params: { id: string; vid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });
  // só desfaz vínculo em que esta matéria participa
  await prisma.segovAnexada.deleteMany({ where: { id: params.vid, OR: [{ segovId: params.id }, { anexadaId: params.id }] } });
  return NextResponse.json({ ok: true });
}
