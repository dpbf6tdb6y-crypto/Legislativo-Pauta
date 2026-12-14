import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";

// Liga esta norma a outra usando um vínculo cadastrado em Configurações (ex.: altera, revoga).
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "proposicoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const { alvoId, vinculoId } = await req.json();
  if (!alvoId || !vinculoId) return NextResponse.json({ error: "Escolha o vínculo e a norma" }, { status: 400 });
  if (alvoId === params.id) return NextResponse.json({ error: "Uma norma não pode se ligar a ela mesma" }, { status: 400 });

  const [opcao, origem, alvo] = await Promise.all([
    prisma.configOpcao.findFirst({ where: { id: vinculoId, tipo: "aux_vinculo_norma", ativo: true } }),
    prisma.normaJuridica.findUnique({ where: { id: params.id }, select: { id: true } }),
    prisma.normaJuridica.findUnique({ where: { id: alvoId }, select: { id: true } }),
  ]);
  if (!opcao) return NextResponse.json({ error: "Vínculo não cadastrado em Configurações" }, { status: 400 });
  if (!origem || !alvo) return NextResponse.json({ error: "Norma não encontrada" }, { status: 404 });

  const ativo = opcao.nome;
  const passivo = opcao.descricao2?.trim() || `${opcao.nome} (inverso)`;
  const repetido = await prisma.normaVinculo.findUnique({ where: { origemId_alvoId_ativo: { origemId: params.id, alvoId, ativo } } });
  if (repetido) return NextResponse.json({ error: "Esse vínculo já existe" }, { status: 409 });

  const item = await prisma.normaVinculo.create({
    data: { origemId: params.id, alvoId, ativo, passivo, criadoPor: session.user?.name ?? null },
  });
  return NextResponse.json(item, { status: 201 });
}
