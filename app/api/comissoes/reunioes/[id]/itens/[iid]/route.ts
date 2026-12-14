import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

const RESULTADOS = ["favoravel", "contrario", "vista", "adiado", "retirado"];

export async function PUT(req: Request, { params }: { params: { id: string; iid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { resultado, observacao } = await req.json();
  if (resultado && !RESULTADOS.includes(resultado)) return NextResponse.json({ error: "Resultado inválido" }, { status: 400 });
  await prisma.pautaReuniaoItem.updateMany({
    where: { id: params.iid, reuniaoId: params.id },
    data: { resultado: resultado || null, ...(observacao !== undefined ? { observacao: observacao || null } : {}) },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: { params: { id: string; iid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });
  await prisma.pautaReuniaoItem.deleteMany({ where: { id: params.iid, reuniaoId: params.id } });
  return NextResponse.json({ ok: true });
}
