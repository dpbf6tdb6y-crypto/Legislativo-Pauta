import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.audienciaPublica.findMany({
    orderBy: { data: "desc" },
    take: 300,
    include: { comissao: { select: { id: true, nome: true } }, segov: { select: { id: true, tipo: true, numero: true, ano: true } } },
  });
  return NextResponse.json(itens);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeCriar")) return NextResponse.json({ error: "Sem permissão para cadastrar" }, { status: 403 });

  const b = await req.json();
  const titulo = String(b.titulo ?? "").trim().slice(0, 250);
  const data = new Date(b.data);
  if (!titulo || Number.isNaN(data.getTime())) return NextResponse.json({ error: "Informe o título e a data" }, { status: 400 });
  const item = await prisma.audienciaPublica.create({
    data: {
      titulo, data,
      tipo: String(b.tipo ?? "").trim().slice(0, 120) || null,
      local: String(b.local ?? "").trim().slice(0, 250) || null,
      observacao: String(b.observacao ?? "").trim() || null,
      comissaoId: b.comissaoId || null,
      segovId: b.segovId || null,
    },
  });
  return NextResponse.json(item, { status: 201 });
}
