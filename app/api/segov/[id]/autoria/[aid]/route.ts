import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

// Define o tipo de autor (valor de Configurações > Tabelas auxiliares) de um autor da proposição.
export async function PATCH(req: Request, { params }: { params: { id: string; aid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { tipoAutor } = await req.json();
  const nome = typeof tipoAutor === "string" ? tipoAutor.trim().slice(0, 120) : "";
  const r = await prisma.segovAutoria.updateMany({ where: { id: params.aid, segovId: params.id }, data: { tipoAutor: nome || null } });
  if (r.count === 0) return NextResponse.json({ error: "Autor não encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
