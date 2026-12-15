import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { registrarAuditoria } from "@/lib/auditoria";
import { temPermissao } from "@/lib/permissoes";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const data = await prisma.sessao.findUnique({
    where: { id: params.id },
    include: {
      itens: {
        include: {
          proposicao: {
            include: {
              autores: { include: { vereador: true } },
              comissoes: { include: { comissao: true }, orderBy: { ordem: "asc" } },
            },
          },
        },
        orderBy: { ordem: "asc" },
      },
    },
  });
  if (!data) return NextResponse.json(data);

  // Itens do cadastro de proposições (Segov) e de requerimentos, com os dados para exibir
  const cad = await prisma.pautaCadastro.findMany({ where: { sessaoId: params.id }, orderBy: { ordem: "asc" } });
  const idsSegov = cad.filter(c => c.origem === "segov").map(c => c.refId);
  const idsReq = cad.filter(c => c.origem === "requerimento").map(c => c.refId);
  const [segovs, reqs] = await Promise.all([
    prisma.segov.findMany({ where: { id: { in: idsSegov } }, include: { vereador: true } }),
    prisma.requerimento.findMany({ where: { id: { in: idsReq } }, include: { vereador: true } }),
  ]);
  const cadastros = cad.map(c => {
    const s = c.origem === "segov" ? segovs.find(x => x.id === c.refId) : undefined;
    const r = c.origem === "requerimento" ? reqs.find(x => x.id === c.refId) : undefined;
    const base = s ?? r;
    return {
      id: c.id, origem: c.origem, refId: c.refId, secao: c.secao, ordem: c.ordem,
      resultado: c.resultado, aplicado: !!c.aplicadoEm, observacoes: c.observacoes,
      tipo: base?.tipo ?? "", numero: base?.numero ?? "", ano: base?.ano ?? 0,
      texto: s?.ementa ?? r?.descricao ?? "(cadastro removido)",
      autor: base?.vereador?.nome ?? base?.autorNome ?? "",
    };
  });
  return NextResponse.json({ ...data, cadastros });
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir", "sessoes")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });

  await prisma.pautaItem.deleteMany({ where: { sessaoId: params.id } });
  const sessao = await prisma.sessao.delete({ where: { id: params.id } });

  await registrarAuditoria({
    acao: "excluir_sessao",
    entidade: "Sessao",
    entidadeId: sessao.id,
    referencia: `${sessao.tipo} — ${new Date(sessao.data).toLocaleDateString("pt-BR")}`,
    usuarioId: (session.user as any).id,
    usuarioNome: session.user?.name ?? undefined,
  });

  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const body = await req.json();
  const { itens, ...rest } = body;
  if (rest.data) rest.data = new Date(rest.data);
  const data = await prisma.sessao.update({ where: { id: params.id }, data: rest });

  if (itens) {
    await prisma.pautaItem.deleteMany({ where: { sessaoId: params.id } });
    await prisma.pautaItem.createMany({
      data: itens.map((item: { proposicaoId: string; ordem: number; secao?: string; resultado?: string; observacoes?: string }) => ({
        sessaoId: params.id,
        proposicaoId: item.proposicaoId,
        ordem: item.ordem,
        secao: item.secao ?? "votacao",
        resultado: item.resultado,
        observacoes: item.observacoes,
      })),
    });
  }

  await registrarAuditoria({
    acao: "atualizar_sessao",
    entidade: "Sessao",
    entidadeId: data.id,
    referencia: `${data.tipo} — ${new Date(data.data).toLocaleDateString("pt-BR")}`,
    usuarioId: (session.user as any).id,
    usuarioNome: session.user?.name ?? undefined,
  });

  return NextResponse.json(data);
}
