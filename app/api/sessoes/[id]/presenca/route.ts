import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

const STATUS = ["presente", "ausente", "justificado"];

// Vereadores ativos do Legislativo com a presença já registrada (se houver).
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const [vereadores, presencas] = await Promise.all([
    prisma.vereador.findMany({ where: { ativo: true, poder: "legislativo" }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.sessaoPresenca.findMany({ where: { sessaoId: params.id } }),
  ]);
  const mapa = new Map(presencas.map(p => [p.vereadorId, p]));
  return NextResponse.json({
    registrada: presencas.length > 0,
    vereadores: vereadores.map(v => ({
      ...v, status: mapa.get(v.id)?.status ?? null, justificativa: mapa.get(v.id)?.justificativa ?? "",
    })),
  });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const sessao = await prisma.sessao.findUnique({ where: { id: params.id }, select: { status: true } });
  if (!sessao) return NextResponse.json({ error: "Sessão não encontrada" }, { status: 404 });
  if (sessao.status !== "agendada") return NextResponse.json({ error: "Reabra a sessão para alterar a presença" }, { status: 409 });

  const { presencas } = await req.json();
  if (!Array.isArray(presencas) || presencas.some((p: any) => !p?.vereadorId || !STATUS.includes(p.status))) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }
  await prisma.$transaction([
    prisma.sessaoPresenca.deleteMany({ where: { sessaoId: params.id } }),
    prisma.sessaoPresenca.createMany({
      data: presencas.map((p: any) => ({
        sessaoId: params.id, vereadorId: p.vereadorId, status: p.status,
        justificativa: p.status === "justificado" ? (p.justificativa || null) : null,
      })),
    }),
  ]);
  return NextResponse.json({ ok: true });
}
