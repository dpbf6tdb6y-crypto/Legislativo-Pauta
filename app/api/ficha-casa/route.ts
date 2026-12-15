import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { CAMPOS_FICHA, TIPO_FICHA, limparFicha } from "@/lib/ficha-casa";

// Guarda cada campo como um valor de ConfigOpcao (tipo "ficha_casa"; nome = campo, codigo = texto). Sem tabela nova.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.configOpcao.findMany({ where: { tipo: TIPO_FICHA } });
  const por = new Map(itens.map(i => [i.nome, i.codigo ?? ""]));
  return NextResponse.json(Object.fromEntries(CAMPOS_FICHA.map(c => [c.chave, por.get(c.chave) ?? ""])));
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeGerenciarVereadores")) return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  const ficha = limparFicha(await req.json());
  const existentes = await prisma.configOpcao.findMany({ where: { tipo: TIPO_FICHA } });
  for (const c of CAMPOS_FICHA) {
    const atual = existentes.find(e => e.nome === c.chave);
    if (atual) await prisma.configOpcao.update({ where: { id: atual.id }, data: { codigo: ficha[c.chave] } });
    else await prisma.configOpcao.create({ data: { tipo: TIPO_FICHA, nome: c.chave, codigo: ficha[c.chave] } });
  }
  return NextResponse.json(ficha);
}
