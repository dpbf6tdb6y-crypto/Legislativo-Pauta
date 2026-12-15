import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeGerenciarVereadores")) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  const b = await req.json();
  const data: { nome?: string; descricao?: string | null; ativa?: boolean } = {};
  if ("nome" in b) {
    const nome = String(b.nome ?? "").trim().slice(0, 150);
    if (!nome) return NextResponse.json({ error: "Informe o nome da frente" }, { status: 400 });
    const outra = await prisma.frenteParlamentar.findUnique({ where: { nome } });
    if (outra && outra.id !== params.id) return NextResponse.json({ error: "Já existe uma frente com esse nome" }, { status: 409 });
    data.nome = nome;
  }
  if ("descricao" in b) data.descricao = String(b.descricao ?? "").trim() || null;
  if ("ativa" in b) data.ativa = !!b.ativa;

  const ids: string[] | null = Array.isArray(b.vereadorIds) ? Array.from(new Set(b.vereadorIds as string[])) : null;
  await prisma.$transaction([
    prisma.frenteParlamentar.update({ where: { id: params.id }, data }),
    ...(ids ? [
      prisma.frenteMembro.deleteMany({ where: { frenteId: params.id } }),
      prisma.frenteMembro.createMany({ data: ids.map(vereadorId => ({ frenteId: params.id, vereadorId })) }),
    ] : []),
  ]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeGerenciarVereadores")) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  await prisma.frenteParlamentar.deleteMany({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
