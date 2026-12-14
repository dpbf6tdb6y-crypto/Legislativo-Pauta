import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.segovAutoria.findMany({
    where: { segovId: params.id },
    include: { vereador: { select: { id: true, nome: true } } },
    orderBy: { ordem: "asc" },
  });
  return NextResponse.json(itens);
}

// Troca a lista de autores. O primeiro (ou o marcado como principal) também vira o vereadorId do Segov.
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { vereadorIds, principalId } = await req.json();
  if (!Array.isArray(vereadorIds)) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  const ids: string[] = Array.from(new Set(vereadorIds as string[]));
  const principal = ids.includes(principalId) ? principalId : ids[0] ?? null;

  const antes = await prisma.segovAutoria.findMany({ where: { segovId: params.id }, select: { vereadorId: true, tipoAutor: true } });
  const tipos = new Map(antes.map(a => [a.vereadorId, a.tipoAutor]));

  await prisma.$transaction([
    prisma.segovAutoria.deleteMany({ where: { segovId: params.id } }),
    prisma.segovAutoria.createMany({
      data: ids.map((vereadorId, ordem) => ({ segovId: params.id, vereadorId, ordem, principal: vereadorId === principal, tipoAutor: tipos.get(vereadorId) ?? null })),
    }),
    prisma.segov.update({ where: { id: params.id }, data: { vereadorId: principal } }),
  ]);
  return NextResponse.json({ ok: true, principal });
}
