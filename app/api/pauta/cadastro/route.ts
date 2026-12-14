import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

// Põe itens do cadastro de proposições (Segov) ou de requerimentos na pauta de uma sessão.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { sessaoId, origem, ids, secao } = await req.json();
  if (!sessaoId || !["segov", "requerimento"].includes(origem) || !Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }
  const secaoFinal = secao || (origem === "requerimento" ? "requerimento" : "votacao");

  const existentes = await prisma.pautaCadastro.findMany({ where: { sessaoId, secao: secaoFinal } });
  const ja = new Set(existentes.filter(e => e.origem === origem).map(e => e.refId));
  const novos = (ids as string[]).filter(id => !ja.has(id));
  const proxima = existentes.length + 1;

  if (novos.length > 0) {
    await prisma.pautaCadastro.createMany({
      data: novos.map((refId, i) => ({ sessaoId, origem, refId, secao: secaoFinal, ordem: proxima + i })),
      skipDuplicates: true,
    });
  }
  return NextResponse.json({ adicionadas: novos.length, duplicadas: ids.length - novos.length });
}
