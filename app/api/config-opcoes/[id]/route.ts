import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { ehTabelaAuxiliar, validarOpcaoAuxiliar } from "@/lib/tabelas-auxiliares";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const body = await req.json();
  const atual = await prisma.configOpcao.findUnique({ where: { id: params.id } });
  if (!atual) return NextResponse.json({ error: "Não encontrado" }, { status: 404 });

  // só os campos de uma opção; o tipo (a lista) nunca muda por aqui
  const data: { nome?: string; codigo?: string | null; descricao2?: string | null; ativo?: boolean; ordem?: number } = {};
  if (typeof body.nome === "string") data.nome = body.nome.trim();
  if ("codigo" in body) data.codigo = body.codigo ? String(body.codigo).trim() : null;
  if (typeof body.ativo === "boolean") data.ativo = body.ativo;
  if (Number.isInteger(body.ordem)) data.ordem = body.ordem;
  if (ehTabelaAuxiliar(atual.tipo)) {
    if ("descricao2" in body) data.descricao2 = body.descricao2 ? String(body.descricao2).trim() : null;
    const erro = validarOpcaoAuxiliar(atual.tipo, {
      nome: data.nome ?? atual.nome,
      codigo: "codigo" in data ? data.codigo : atual.codigo,
      descricao2: "descricao2" in data ? data.descricao2 : atual.descricao2,
    });
    if (erro) return NextResponse.json({ error: erro }, { status: 400 });
  }
  try {
    const opcao = await prisma.configOpcao.update({ where: { id: params.id }, data });
    return NextResponse.json(opcao);
  } catch (e: any) {
    if (e?.code === "P2002") return NextResponse.json({ error: "Já existe um item com este nome nesta lista" }, { status: 409 });
    throw e;
  }
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });

  await prisma.configOpcao.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
