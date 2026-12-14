import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { validarAnexada } from "@/lib/segov-anexos";

// Matérias anexadas a esta (anexadas) e a matéria principal, se esta for anexada (principal).
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const sel = { id: true, tipo: true, numero: true, ano: true, ementa: true };
  const [anexadas, principal] = await Promise.all([
    prisma.segovAnexada.findMany({ where: { segovId: params.id }, include: { anexada: { select: sel } }, orderBy: { createdAt: "asc" } }),
    prisma.segovAnexada.findFirst({ where: { anexadaId: params.id }, include: { segov: { select: sel } } }),
  ]);
  return NextResponse.json({
    anexadas: anexadas.map(a => ({ vinculoId: a.id, ...a.anexada })),
    principal: principal ? { vinculoId: principal.id, ...principal.segov } : null,
  });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { anexadaId } = await req.json();
  const existe = await prisma.segov.findUnique({ where: { id: String(anexadaId ?? "") }, select: { id: true } });
  if (!existe) return NextResponse.json({ error: "Matéria a anexar não encontrada" }, { status: 404 });

  const pares = await prisma.segovAnexada.findMany({
    where: { OR: [{ segovId: { in: [params.id, anexadaId] } }, { anexadaId: { in: [params.id, anexadaId] } }] },
    select: { segovId: true, anexadaId: true },
  });
  const erro = validarAnexada(params.id, anexadaId, pares);
  if (erro) return NextResponse.json({ error: erro }, { status: 400 });

  const item = await prisma.segovAnexada.create({ data: { segovId: params.id, anexadaId } });
  return NextResponse.json(item, { status: 201 });
}
