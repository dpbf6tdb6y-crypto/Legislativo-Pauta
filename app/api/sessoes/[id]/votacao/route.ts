import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { temPermissao } from "@/lib/permissoes";
import { VOTOS, placar, podeVotar, resultadoMaioriaSimples } from "@/lib/votacao-plenario";

const ORIGENS = ["proposicao", "segov", "requerimento"];

// Votos nominais de um item da pauta, com o placar e os vereadores que podem votar.
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const sp = new URL(req.url).searchParams;
  const origem = sp.get("origem") ?? "";
  const refId = sp.get("refId") ?? "";
  const rodada = parseInt(sp.get("rodada") ?? "1", 10) || 1;
  if (!ORIGENS.includes(origem) || !refId) return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });

  const [votos, presencas, vereadores, escolhido] = await Promise.all([
    prisma.votoPlenario.findMany({ where: { sessaoId: params.id, origem, refId, rodada } }),
    prisma.sessaoPresenca.findMany({ where: { sessaoId: params.id } }),
    prisma.vereador.findMany({ where: { ativo: true, poder: "legislativo" }, orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.resultadoVotacaoItem.findUnique({ where: { sessaoId_origem_refId_rodada: { sessaoId: params.id, origem, refId, rodada } } }),
  ]);
  const status = new Map(presencas.map(p => [p.vereadorId, p.status]));
  const pl = placar(votos);
  return NextResponse.json({
    resultadoEscolhido: escolhido ? { rotulo: escolhido.rotulo, contaComo: escolhido.contaComo } : null,
    placar: pl,
    resultado: resultadoMaioriaSimples(pl),
    presencaRegistrada: presencas.length > 0,
    vereadores: vereadores
      .filter(v => podeVotar(status.get(v.id), presencas.length > 0))
      .map(v => ({ ...v, voto: votos.find(x => x.vereadorId === v.id)?.voto ?? null })),
  });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  if (!temPermissao(session.user as any, "podeEditar", "sessoes")) return NextResponse.json({ error: "Sem permissão para editar" }, { status: 403 });

  const sessao = await prisma.sessao.findUnique({ where: { id: params.id }, select: { status: true } });
  if (!sessao) return NextResponse.json({ error: "Sessão não encontrada" }, { status: 404 });
  if (sessao.status !== "agendada") return NextResponse.json({ error: "Reabra a sessão para alterar votos" }, { status: 409 });

  const { origem, refId, votos, rodada: rodadaBody, resultadoOpcaoId } = await req.json();
  const rodada = parseInt(rodadaBody, 10) || 1;
  if (!ORIGENS.includes(origem) || !refId || !Array.isArray(votos)
    || votos.some((v: any) => !v?.vereadorId || !(VOTOS as string[]).includes(v.voto))) {
    return NextResponse.json({ error: "Dados inválidos" }, { status: 400 });
  }

  const presencas = await prisma.sessaoPresenca.findMany({ where: { sessaoId: params.id } });
  const status = new Map(presencas.map(p => [p.vereadorId, p.status]));
  const barrado = votos.find((v: any) => !podeVotar(status.get(v.vereadorId), presencas.length > 0));
  if (barrado) return NextResponse.json({ error: "Há voto de vereador que não está presente" }, { status: 400 });

  await prisma.$transaction([
    prisma.votoPlenario.deleteMany({ where: { sessaoId: params.id, origem, refId, rodada } }),
    prisma.votoPlenario.createMany({
      data: votos.map((v: any) => ({ sessaoId: params.id, origem, refId, rodada, vereadorId: v.vereadorId, voto: v.voto })),
    }),
  ]);
  // resultado com quórum, escolhido na tabela auxiliar "Resultados de votação" (só se a lista tiver itens)
  if (resultadoOpcaoId !== undefined) {
    const chave = { sessaoId_origem_refId_rodada: { sessaoId: params.id, origem, refId, rodada } };
    if (!resultadoOpcaoId) {
      await prisma.resultadoVotacaoItem.deleteMany({ where: { sessaoId: params.id, origem, refId, rodada } });
    } else {
      const op = await prisma.configOpcao.findFirst({ where: { id: String(resultadoOpcaoId), tipo: "aux_resultado_votacao", ativo: true } });
      if (!op) return NextResponse.json({ error: "Resultado inválido" }, { status: 400 });
      await prisma.resultadoVotacaoItem.upsert({
        where: chave,
        update: { rotulo: op.nome, contaComo: op.codigo },
        create: { sessaoId: params.id, origem, refId, rodada, rotulo: op.nome, contaComo: op.codigo },
      });
    }
  }
  const pl = placar(votos);
  return NextResponse.json({ placar: pl, resultado: resultadoMaioriaSimples(pl) });
}
