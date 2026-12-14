import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { emailValido } from "@/lib/acompanhamento";
import { prazoInicial } from "@/lib/acompanhamento-prazo";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.segovAcompanhamento.findMany({
    where: { segovId: params.id }, orderBy: { createdAt: "asc" },
    select: { id: true, email: true, criadoPor: true, createdAt: true, venceEm: true },
  });
  return NextResponse.json(itens);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const email = String((await req.json()).email ?? "").trim().toLowerCase();
  if (!emailValido(email)) return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });
  const existe = await prisma.segov.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!existe) return NextResponse.json({ error: "Proposição não encontrada" }, { status: 404 });
  const item = await prisma.segovAcompanhamento.upsert({
    where: { segovId_email: { segovId: params.id, email } },
    update: {},
    create: { segovId: params.id, email, criadoPor: session.user?.name ?? "usuário", venceEm: prazoInicial(new Date()) },
    select: { id: true, email: true },
  });
  return NextResponse.json(item, { status: 201 });
}
