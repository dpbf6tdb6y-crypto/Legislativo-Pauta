import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { origem, ids } = await req.json();
  if (!["segov", "requerimento"].includes(origem) || !Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }
  const existentes = await prisma.pautaReuniaoItem.findMany({ where: { reuniaoId: params.id } });
  const ja = new Set(existentes.filter(e => e.origem === origem).map(e => e.refId));
  const novos = (ids as string[]).filter(id => !ja.has(id));
  if (novos.length) {
    await prisma.pautaReuniaoItem.createMany({
      data: novos.map((refId, i) => ({ reuniaoId: params.id, origem, refId, ordem: existentes.length + 1 + i })),
      skipDuplicates: true,
    });
  }
  return NextResponse.json({ adicionadas: novos.length, duplicadas: ids.length - novos.length });
}
