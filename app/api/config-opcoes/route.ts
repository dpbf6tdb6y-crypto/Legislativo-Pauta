import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { ehTabelaAuxiliar, validarOpcaoAuxiliar } from "@/lib/tabelas-auxiliares";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const tipo = searchParams.get("tipo");
  const incluirInativos = searchParams.get("incluirInativos") === "1";
  const opcoes = await prisma.configOpcao.findMany({
    where: { ...(tipo ? { tipo } : {}), ...(incluirInativos ? {} : { ativo: true }) },
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
  });
  return NextResponse.json(opcoes);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeCriar")) return NextResponse.json({ error: "Sem permissão para cadastrar" }, { status: 403 });

  const body = await req.json();
  const { tipo, nome, codigo, descricao2 } = body;
  if (!tipo || !nome) return NextResponse.json({ error: "tipo e nome obrigatórios" }, { status: 400 });
  const aux = ehTabelaAuxiliar(tipo);
  if (aux) {
    const erro = validarOpcaoAuxiliar(tipo, { nome, codigo, descricao2 });
    if (erro) return NextResponse.json({ error: erro }, { status: 400 });
  }
  const count = await prisma.configOpcao.count({ where: { tipo } });
  try {
    const opcao = await prisma.configOpcao.create({
      data: { tipo, nome: nome.trim(), codigo: codigo || null, ...(aux ? { descricao2: descricao2 ? String(descricao2).trim() : null } : {}), ordem: count },
    });
    return NextResponse.json(opcao, { status: 201 });
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Já existe um item com este nome nesta lista" }, { status: 409 });
    throw e;
  }
}
