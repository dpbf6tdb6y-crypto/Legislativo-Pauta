import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { proximoNumeroProtocolo } from "@/lib/protocolo";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const ano = parseInt(new URL(req.url).searchParams.get("ano") ?? "", 10);
  const itens = await prisma.protocolo.findMany({
    where: ano ? { ano } : {},
    orderBy: [{ ano: "desc" }, { numero: "desc" }],
    take: 500,
    include: { segov: { select: { id: true, tipo: true, numero: true, ano: true } } },
  });
  return NextResponse.json(itens);
}

// Gera o próximo número do ano. Se duas pessoas protocolarem juntas, a restrição do banco barra a repetição e tentamos de novo.
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeCriar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para cadastrar" }, { status: 403 });

  const b = await req.json();
  const assunto = String(b.assunto ?? "").trim().slice(0, 300);
  if (!assunto) return NextResponse.json({ error: "Informe o assunto do protocolo" }, { status: 400 });
  const ano = new Date().getFullYear();

  for (let tentativa = 0; tentativa < 5; tentativa++) {
    const doAno = await prisma.protocolo.findMany({ where: { ano }, select: { numero: true } });
    const numero = proximoNumeroProtocolo(doAno.map(d => d.numero));
    try {
      const item = await prisma.protocolo.create({
        data: { numero, ano, assunto, tipo: String(b.tipo ?? "").trim().slice(0, 120) || null, segovId: b.segovId || null, criadoPor: session.user?.name ?? null },
      });
      return NextResponse.json(item, { status: 201 });
    } catch (e: any) {
      if (e?.code !== "P2002") throw e;
    }
  }
  return NextResponse.json({ error: "Não foi possível gerar o número agora. Tente de novo." }, { status: 409 });
}
