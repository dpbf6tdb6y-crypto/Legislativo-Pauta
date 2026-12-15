import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.frenteParlamentar.findMany({
    orderBy: { nome: "asc" },
    include: { membros: { include: { vereador: { select: { id: true, nome: true, apelido: true } } } } },
  });
  return NextResponse.json(itens);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeGerenciarVereadores")) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });

  const b = await req.json();
  const nome = String(b.nome ?? "").trim().slice(0, 150);
  if (!nome) return NextResponse.json({ error: "Informe o nome da frente" }, { status: 400 });
  if (await prisma.frenteParlamentar.findUnique({ where: { nome } })) return NextResponse.json({ error: "Já existe uma frente com esse nome" }, { status: 409 });
  const ids: string[] = Array.from(new Set(Array.isArray(b.vereadorIds) ? b.vereadorIds : []));
  const item = await prisma.frenteParlamentar.create({
    data: { nome, descricao: String(b.descricao ?? "").trim() || null, membros: { create: ids.map(vereadorId => ({ vereadorId })) } },
  });
  return NextResponse.json(item, { status: 201 });
}
