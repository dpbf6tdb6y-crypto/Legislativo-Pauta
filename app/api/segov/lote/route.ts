import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { temPermissao } from "@/lib/permissoes";
import { avisarMudancaStatus } from "@/lib/acompanhamento";
import { STATUS_VALIDOS, MAX_LOTE, planejarAnexacoes } from "@/lib/segov-lote";

// Ações sobre várias proposições de uma vez: { acao: "status", ids, status } ou { acao: "anexar", ids, principalId }.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const b = await req.json();
  const ids: string[] = Array.isArray(b.ids) ? Array.from(new Set(b.ids.map(String))) as string[] : [];
  if (ids.length === 0 || ids.length > MAX_LOTE) return NextResponse.json({ error: `Escolha de 1 a ${MAX_LOTE} proposições` }, { status: 400 });
  const usuario = { usuarioId: (session.user as any).id, usuarioNome: session.user?.name ?? undefined };

  if (b.acao === "status") {
    if (!(STATUS_VALIDOS as readonly string[]).includes(b.status)) return NextResponse.json({ error: "Status inválido" }, { status: 400 });
    const antes = await prisma.segov.findMany({ where: { id: { in: ids } }, select: { id: true, tipo: true, numero: true, ano: true, status: true } });
    const mudam = antes.filter(a => a.status !== b.status);
    await prisma.segov.updateMany({ where: { id: { in: mudam.map(m => m.id) } }, data: { status: b.status } });
    for (const m of mudam) {
      await registrarAuditoria({ acao: "atualizar_segov", entidade: "Segov", entidadeId: m.id, referencia: `${m.tipo} ${m.numero}/${m.ano}`, ...usuario });
      await avisarMudancaStatus(m.id, m.status, b.status);
    }
    return NextResponse.json({ alteradas: mudam.length, iguais: antes.length - mudam.length, naoEncontradas: ids.length - antes.length });
  }

  if (b.acao === "anexar") {
    const principalId = String(b.principalId ?? "");
    const principal = await prisma.segov.findUnique({ where: { id: principalId }, select: { id: true } });
    if (!principal) return NextResponse.json({ error: "Matéria principal não encontrada" }, { status: 404 });
    const existentes = await prisma.segov.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const achados = new Set(existentes.map(e => e.id));
    const pares = await prisma.segovAnexada.findMany({
      where: { OR: [{ segovId: { in: [principalId, ...ids] } }, { anexadaId: { in: [principalId, ...ids] } }] },
      select: { segovId: true, anexadaId: true },
    });
    const plano = planejarAnexacoes(principalId, ids.filter(i => achados.has(i)), pares);
    if (plano.aceitas.length) {
      await prisma.segovAnexada.createMany({ data: plano.aceitas.map(anexadaId => ({ segovId: principalId, anexadaId })), skipDuplicates: true });
    }
    return NextResponse.json({ anexadas: plano.aceitas.length, recusadas: plano.recusadas });
  }

  return NextResponse.json({ error: "Ação desconhecida" }, { status: 400 });
}
