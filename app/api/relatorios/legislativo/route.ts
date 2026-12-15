import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { contarPor, presencaPorVereador, votosPorVereador, acharInconsistencias } from "@/lib/relatorios-legislativo";

// ?tipo=por-autor | por-status | presenca | votos | inconsistencias   (opcional: &ano=2026)
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const tipo = sp.get("tipo");
  const ano = parseInt(sp.get("ano") ?? "", 10);
  const vereadores = await prisma.vereador.findMany({ select: { id: true, nome: true, apelido: true } });
  const nomes = new Map(vereadores.map(v => [v.id, v.apelido || v.nome]));

  if (tipo === "por-autor") {
    const itens = await prisma.segov.findMany({
      where: ano ? { ano } : {},
      select: { vereadorId: true, autorNome: true, autorias: { select: { vereadorId: true } } },
    });
    const linhas = itens.flatMap(s => {
      const ids = new Set([...(s.vereadorId ? [s.vereadorId] : []), ...s.autorias.map(a => a.vereadorId)]);
      return ids.size ? Array.from(ids).map(id => nomes.get(id) ?? id) : [s.autorNome || ""];
    });
    return NextResponse.json(contarPor(linhas, x => x).map(r => ({ Autor: r.grupo, Proposições: r.total })));
  }
  if (tipo === "por-status") {
    const itens = await prisma.segov.findMany({ where: ano ? { ano } : {}, select: { status: true } });
    return NextResponse.json(contarPor(itens, i => i.status).map(r => ({ Status: r.grupo, Proposições: r.total })));
  }
  if (tipo === "presenca") {
    const reg = await prisma.sessaoPresenca.findMany({
      where: ano ? { sessao: { data: { gte: new Date(ano, 0, 1), lt: new Date(ano + 1, 0, 1) } } } : {},
      select: { vereadorId: true, status: true },
    });
    return NextResponse.json(presencaPorVereador(reg, nomes));
  }
  if (tipo === "votos") {
    const reg = await prisma.votoPlenario.findMany({
      where: ano ? { sessao: { data: { gte: new Date(ano, 0, 1), lt: new Date(ano + 1, 0, 1) } } } : {},
      select: { vereadorId: true, voto: true },
    });
    return NextResponse.json(votosPorVereador(reg, nomes));
  }
  if (tipo === "inconsistencias") {
    const [segovs, normas, sessoes] = await Promise.all([
      prisma.segov.findMany({ select: { id: true, tipo: true, numero: true, ano: true, ementa: true, status: true, vereadorId: true, autorNome: true, autorias: { select: { id: true }, take: 1 } } }),
      prisma.normaJuridica.findMany({ where: { segovId: { not: null } }, select: { segovId: true } }),
      prisma.sessao.findMany({
        where: { status: "fechada" },
        select: { id: true, data: true, tipo: true, cadastros: { where: { resultado: null }, select: { id: true } } },
        orderBy: { data: "desc" }, take: 200,
      }),
    ]);
    const comNorma = new Set(normas.map(n => n.segovId));
    const lista = acharInconsistencias({
      segovs: segovs.map(s => ({ id: s.id, tipo: s.tipo, numero: s.numero, ano: s.ano, ementa: s.ementa, status: s.status, temAutor: !!(s.vereadorId || s.autorNome || s.autorias.length), temNorma: comNorma.has(s.id) })),
      sessoes: sessoes.map(s => ({ id: s.id, data: s.data.toLocaleDateString("pt-BR", { timeZone: "UTC" }), tipo: s.tipo, semResultado: s.cadastros.length })),
    });
    return NextResponse.json(lista);
  }
  return NextResponse.json({ error: "Relatório desconhecido" }, { status: 400 });
}
