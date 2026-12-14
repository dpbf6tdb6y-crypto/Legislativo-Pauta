import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const data = await prisma.reuniaoComissao.findMany({
    orderBy: { data: "desc" },
    include: { comissao: { select: { id: true, nome: true, sigla: true } }, _count: { select: { itens: true } } },
    take: 200,
  });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeCriar", "sessoes")) return NextResponse.json({ error: "Sem permissão para cadastrar" }, { status: 403 });

  const { comissaoId, data, hora, local, observacao } = await req.json();
  const d = new Date(data);
  if (!comissaoId || !data || Number.isNaN(d.getTime())) return NextResponse.json({ error: "Informe a comissão e a data" }, { status: 400 });
  const item = await prisma.reuniaoComissao.create({
    data: { comissaoId, data: d, hora: hora || null, local: local || null, observacao: observacao || null },
  });
  return NextResponse.json(item, { status: 201 });
}
