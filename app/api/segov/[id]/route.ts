import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { temPermissao } from "@/lib/permissoes";
import { camposRegime } from "@/lib/regime-tramitacao";
import { avisarMudancaStatus } from "@/lib/acompanhamento";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const body = await req.json();
  const antes = await prisma.segov.findUnique({ where: { id: params.id }, select: { status: true } });
  const item = await prisma.segov.update({
    where: { id: params.id },
    data: {
      numero: body.numero,
      ano: parseInt(body.ano) || new Date().getFullYear(),
      tipo: body.tipo,
      ementa: body.ementa,
      vereadorId: body.vereadorId || null,
      autorNome: body.autorNome || null,
      status: body.status,
      dataEnvio: body.dataEnvio ? new Date(body.dataEnvio) : null,
      observacao: body.observacao || null,
      parecerComissao: body.parecerComissao || null,
      proxComissao: body.proxComissao || null,
      fluxo: body.fluxo ?? undefined,
      ...("regimeTramitacao" in body ? camposRegime(body) : {}),
    },
    include: { vereador: true },
  });

  await registrarAuditoria({
    acao: "atualizar_segov",
    entidade: "Segov",
    entidadeId: item.id,
    referencia: `${item.tipo} ${item.numero}/${item.ano}`,
    usuarioId: (session.user as any).id,
    usuarioNome: session.user?.name ?? undefined,
  });

  if (antes && item.status !== antes.status) await avisarMudancaStatus(item.id, antes.status, item.status);

  return NextResponse.json(item);
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir", "proposicoes")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });

  const item = await prisma.segov.delete({ where: { id: params.id } });

  await registrarAuditoria({
    acao: "excluir_segov",
    entidade: "Segov",
    entidadeId: item.id,
    referencia: `${item.tipo} ${item.numero}/${item.ano}`,
    usuarioId: (session.user as any).id,
    usuarioNome: session.user?.name ?? undefined,
  });

  return NextResponse.json({ ok: true });
}
