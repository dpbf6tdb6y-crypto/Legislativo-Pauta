import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

const STATUS = ["agendada", "realizada", "cancelada"];

// Reunião com os itens da pauta já resolvidos (tipo, número, texto).
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const r = await prisma.reuniaoComissao.findUnique({
    where: { id: params.id },
    include: { comissao: { select: { id: true, nome: true, sigla: true } }, itens: { orderBy: { ordem: "asc" } } },
  });
  if (!r) return NextResponse.json({ error: "Não encontrada" }, { status: 404 });

  const idsSegov = r.itens.filter(i => i.origem === "segov").map(i => i.refId);
  const idsReq = r.itens.filter(i => i.origem === "requerimento").map(i => i.refId);
  const [segovs, reqs] = await Promise.all([
    prisma.segov.findMany({ where: { id: { in: idsSegov } }, select: { id: true, tipo: true, numero: true, ano: true, ementa: true } }),
    prisma.requerimento.findMany({ where: { id: { in: idsReq } }, select: { id: true, tipo: true, numero: true, ano: true, descricao: true } }),
  ]);
  const itens = r.itens.map(i => {
    const s = i.origem === "segov" ? segovs.find(x => x.id === i.refId) : undefined;
    const q = i.origem === "requerimento" ? reqs.find(x => x.id === i.refId) : undefined;
    const b = s ?? q;
    return {
      id: i.id, origem: i.origem, refId: i.refId, ordem: i.ordem, resultado: i.resultado, observacao: i.observacao,
      tipo: b?.tipo ?? "", numero: b?.numero ?? "", ano: b?.ano ?? 0, texto: s?.ementa ?? q?.descricao ?? "(cadastro removido)",
    };
  });
  return NextResponse.json({ ...r, itens });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const b = await req.json();
  if (b.status && !STATUS.includes(b.status)) return NextResponse.json({ error: "Situação inválida" }, { status: 400 });
  const data: any = {};
  if (b.status) data.status = b.status;
  if (b.data) { const d = new Date(b.data); if (Number.isNaN(d.getTime())) return NextResponse.json({ error: "Data inválida" }, { status: 400 }); data.data = d; }
  for (const k of ["hora", "local", "observacao"]) if (k in b) data[k] = b[k] || null;
  const item = await prisma.reuniaoComissao.update({ where: { id: params.id }, data });
  return NextResponse.json(item);
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeExcluir", "sessoes")) return NextResponse.json({ error: "Sem permissão para excluir" }, { status: 403 });
  await prisma.reuniaoComissao.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
