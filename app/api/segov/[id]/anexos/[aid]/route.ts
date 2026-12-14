import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { lerPdf } from "@/lib/segov-anexos";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { id: string; aid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return new NextResponse("Não autorizado", { status: 401 });
  const a = await prisma.segovAnexo.findFirst({ where: { id: params.aid, segovId: params.id, removidoEm: null } });
  if (!a) return new NextResponse("Não encontrado", { status: 404 });
  let buf: Buffer;
  try { buf = lerPdf(a.sha256); } catch { return new NextResponse("Arquivo indisponível ou alterado", { status: 410 }); }
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="proposicao-${a.id}.pdf"`,
      "Content-Length": String(buf.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Retirar só esconde: o arquivo e o registro continuam guardados.
export async function DELETE(_: Request, { params }: { params: { id: string; aid: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });
  await prisma.segovAnexo.updateMany({
    where: { id: params.aid, segovId: params.id, removidoEm: null },
    data: { removidoEm: new Date(), removidoPor: session.user?.name ?? "usuário" },
  });
  return NextResponse.json({ ok: true });
}
