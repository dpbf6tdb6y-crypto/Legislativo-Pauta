import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { tiposNormaDisponiveis, proximoNumero } from "@/lib/norma-juridica";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const tipo = sp.get("tipo");
  const ano = parseInt(sp.get("ano") ?? "", 10);
  const segovId = sp.get("segovId");
  const itens = await prisma.normaJuridica.findMany({
    where: { ...(tipo ? { tipo } : {}), ...(ano ? { ano } : {}), ...(segovId ? { segovId } : {}) },
    orderBy: [{ ano: "desc" }, { numero: "desc" }],
    include: {
      segov: { select: { id: true, tipo: true, numero: true, ano: true } },
      vinculosDe: { include: { alvo: { select: { tipo: true, numero: true, ano: true } } } },
      vinculosPara: { include: { origem: { select: { tipo: true, numero: true, ano: true } } } },
    },
    take: 500,
  });
  // sugestão de número para o formulário: ?sugerir=<tipo>&ano=<ano>
  const sugerir = sp.get("sugerir");
  if (sugerir && ano) {
    const doTipo = await prisma.normaJuridica.findMany({ where: { tipo: sugerir, ano }, select: { tipo: true, ano: true, numero: true } });
    return NextResponse.json({ sugestao: proximoNumero(doTipo, sugerir, ano) });
  }
  return NextResponse.json(itens);
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeCriar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para cadastrar" }, { status: 403 });

  const b = await req.json();
  const numero = parseInt(b.numero, 10);
  const ano = parseInt(b.ano, 10);
  const data = new Date(b.data);
  const pub = b.dataPublicacao ? new Date(b.dataPublicacao) : null;
  const extras = await prisma.configOpcao.findMany({ where: { tipo: "aux_tipo_norma", ativo: true }, select: { nome: true } });
  if (!tiposNormaDisponiveis(extras.map(e => e.nome)).includes(b.tipo) || !numero || numero < 1 || !ano || Number.isNaN(data.getTime())
    || !String(b.ementa ?? "").trim() || (pub && Number.isNaN(pub.getTime()))) {
    return NextResponse.json({ error: "Confira tipo, número, ano, data e ementa" }, { status: 400 });
  }
  const repetida = await prisma.normaJuridica.findUnique({ where: { tipo_numero_ano: { tipo: b.tipo, numero, ano } } });
  if (repetida) return NextResponse.json({ error: `${b.tipo} nº ${numero}/${ano} já está cadastrada` }, { status: 409 });

  const item = await prisma.normaJuridica.create({
    data: { tipo: b.tipo, numero, ano, data, dataPublicacao: pub, ementa: String(b.ementa).trim(), observacao: b.observacao || null, assunto: String(b.assunto ?? "").trim().slice(0, 120) || null, segovId: b.segovId || null },
  });
  return NextResponse.json(item, { status: 201 });
}
