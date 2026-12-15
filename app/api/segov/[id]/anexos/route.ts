import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { gravarPdf, MAX_ACESSORIOS, nomeSeguro, TIPOS_ANEXO } from "@/lib/segov-anexos";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const itens = await prisma.segovAnexo.findMany({
    where: { segovId: params.id, removidoEm: null },
    orderBy: { enviadoEm: "desc" },
    select: { id: true, tipo: true, tipoDocumento: true, nome: true, bytes: true, sha256: true, enviadoPor: true, enviadoEm: true },
  });
  return NextResponse.json(itens);
}

// Envia um PDF (multipart: arquivo e tipo). Um novo texto original retira o anterior.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const form = await req.formData();
  const arquivo = form.get("arquivo");
  const tipo = String(form.get("tipo") ?? "");
  if (!(arquivo instanceof File) || !(TIPOS_ANEXO as readonly string[]).includes(tipo)) {
    return NextResponse.json({ error: "Envie o arquivo e o tipo" }, { status: 400 });
  }
  const segov = await prisma.segov.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!segov) return NextResponse.json({ error: "Proposição não encontrada" }, { status: 404 });

  if (tipo === "acessorio") {
    const n = await prisma.segovAnexo.count({ where: { segovId: params.id, tipo, removidoEm: null } });
    if (n >= MAX_ACESSORIOS) return NextResponse.json({ error: `No máximo ${MAX_ACESSORIOS} documentos acessórios` }, { status: 400 });
  }

  const tipoDocumento = tipo === "acessorio" ? String(form.get("tipoDocumento") ?? "").trim().slice(0, 120) || null : null;
  const quem = session.user?.name ?? "usuário";
  let hash: string;
  const buf = Buffer.from(await arquivo.arrayBuffer());
  try { hash = gravarPdf(buf, arquivo.name || "arquivo.pdf"); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }); }

  if (tipo === "texto_original") {
    await prisma.segovAnexo.updateMany({
      where: { segovId: params.id, tipo, removidoEm: null },
      data: { removidoEm: new Date(), removidoPor: quem },
    });
  }
  const item = await prisma.segovAnexo.create({
    data: { segovId: params.id, tipo, nome: nomeSeguro(arquivo.name), bytes: buf.length, sha256: hash, enviadoPor: quem, tipoDocumento },
  });
  return NextResponse.json(item, { status: 201 });
}
