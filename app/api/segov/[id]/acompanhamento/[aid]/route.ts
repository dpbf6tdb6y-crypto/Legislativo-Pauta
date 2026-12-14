import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { renovar } from "@/lib/acompanhamento-prazo";

export async function DELETE(_: Request, { params }: { params: { id: string; aid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });
  await prisma.segovAcompanhamento.deleteMany({ where: { id: params.aid, segovId: params.id } });
  return NextResponse.json({ ok: true });
}

// Renovar por mais 12 meses: só administrador.
export async function PATCH(_: Request, { params }: { params: { id: string; aid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const perfil = (session.user as any)?.perfil;
  if (perfil !== "master" && perfil !== "admin") return NextResponse.json({ error: "Só o administrador pode renovar" }, { status: 403 });

  const atual = await prisma.segovAcompanhamento.findFirst({ where: { id: params.aid, segovId: params.id } });
  if (!atual) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  const item = await prisma.segovAcompanhamento.update({
    where: { id: atual.id },
    data: { venceEm: renovar(atual.venceEm, new Date()), avisadoEm: null },
    select: { id: true, venceEm: true },
  });
  return NextResponse.json(item);
}
