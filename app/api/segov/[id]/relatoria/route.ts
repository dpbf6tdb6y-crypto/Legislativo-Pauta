import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.segovRelatoria.findMany({
    where: { segovId: params.id },
    include: { vereador: { select: { id: true, nome: true } } },
    orderBy: { designadoEm: "desc" },
  });
  return NextResponse.json(itens);
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { vereadorId, comissao, designadoEm } = await req.json();
  if (!vereadorId || !comissao) return NextResponse.json({ error: "Informe o relator e a comissão" }, { status: 400 });
  const data = designadoEm ? new Date(designadoEm) : new Date();
  if (Number.isNaN(data.getTime())) return NextResponse.json({ error: "Data inválida" }, { status: 400 });

  // um relator ativo por comissão: o anterior é destituído na data da nova designação
  await prisma.segovRelatoria.updateMany({
    where: { segovId: params.id, comissao, destituidoEm: null },
    data: { destituidoEm: data, motivoFim: "Substituído por nova designação" },
  });
  const item = await prisma.segovRelatoria.create({
    data: { segovId: params.id, vereadorId, comissao, designadoEm: data },
    include: { vereador: { select: { id: true, nome: true } } },
  });
  return NextResponse.json(item, { status: 201 });
}
