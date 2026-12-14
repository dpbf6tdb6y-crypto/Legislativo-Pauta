import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { RESULTADOS_PAUTA } from "@/lib/pauta-cadastro";

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { resultado, observacoes } = await req.json();
  if (resultado && !(RESULTADOS_PAUTA as string[]).includes(resultado)) {
    return NextResponse.json({ error: "Resultado inválido" }, { status: 400 });
  }
  const item = await prisma.pautaCadastro.update({
    where: { id: params.id },
    data: { resultado: resultado || null, ...(observacoes !== undefined ? { observacoes } : {}) },
  });
  return NextResponse.json(item);
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });
  await prisma.pautaCadastro.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
