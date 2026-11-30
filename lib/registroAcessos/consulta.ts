// Montagem do JSON de GET /api/admin/acessos. Horários sempre em Brasília.
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { aplicarRetencao, encerrarInativas, semAtrapalhar } from './registro';
import {
  FUSO, ONLINE_MS, dataHoraBrasilia, diaBrasilia, duracaoLegivel, inatividadeMin, inicioDoDia, retencaoMeses, somaDias,
} from './regras';

const LIMITE_PADRAO = 100;
const LIMITE_MAXIMO = 1000;

const COMO_TERMINOU: Record<string, string> = {
  em_uso: 'ainda em uso', saiu: 'saiu manualmente', inatividade: 'expirou por inatividade', falha: 'falha no login',
};

export interface Filtros { usuario: string; de: Date | null; ate: Date | null; limite: number }

export function lerFiltros(p: URLSearchParams): { filtros: Filtros } | { erro: string } {
  const datas: Record<'de' | 'ate', Date | null> = { de: null, ate: null };
  for (const nome of ['de', 'ate'] as const) {
    const bruto = (p.get(nome) ?? '').trim();
    if (!bruto) continue;
    datas[nome] = inicioDoDia(bruto);
    if (!datas[nome]) return { erro: `Parâmetro "${nome}" inválido. Use o formato AAAA-MM-DD.` };
  }
  const bruto = (p.get('limite') ?? '').trim();
  const limite = bruto ? Number(bruto) : LIMITE_PADRAO;
  if (!Number.isInteger(limite) || limite < 1) return { erro: 'Parâmetro "limite" inválido. Use um número inteiro a partir de 1.' };
  return { filtros: { usuario: (p.get('usuario') ?? '').trim().slice(0, 200), ...datas, limite: Math.min(limite, LIMITE_MAXIMO) } };
}

type Linha = Prisma.AccessLogGetPayload<{ include: { screens: true } }>;

export function descreverAcesso(r: Linha, agora: Date) {
  const falha = r.outcome === 'falha';
  const duracaoMs = (r.logoutAt ?? r.lastSeenAt).getTime() - r.loginAt.getTime();
  return {
    pessoa: r.userName || '(não identificada)',
    email: r.email,
    entrada: dataHoraBrasilia(r.loginAt),
    saida: falha ? null : dataHoraBrasilia(r.logoutAt),
    ultimaAtividade: falha ? null : dataHoraBrasilia(r.lastSeenAt),
    duracao: falha ? null : duracaoLegivel(duracaoMs),
    duracaoSegundos: falha ? null : Math.max(0, Math.round(duracaoMs / 1000)),
    comoTerminou: COMO_TERMINOU[r.outcome] ?? r.outcome,
    online: r.outcome === 'em_uso' && agora.getTime() - r.lastSeenAt.getTime() <= ONLINE_MS,
    inicio: falha ? null : r.origin === 'retorno' ? 'voltou sem digitar a senha de novo' : 'login',
    modulos: Array.from(new Set(r.screens.map((s) => s.module))),
    telas: r.screens.map((s) => ({ tela: `${s.module} > ${s.screen}`, horario: dataHoraBrasilia(s.openedAt) })),
    dispositivo: r.device,
    ip: r.ip,
  };
}

export async function consultarAcessos(f: Filtros, agora = new Date()) {
  // fecha o que venceu antes de responder; a limpeza dos antigos não pode derrubar a leitura
  await encerrarInativas(agora);
  await semAtrapalhar('apagar registros antigos', () => aplicarRetencao(agora));

  const e: Prisma.AccessLogWhereInput[] = [];
  if (f.usuario) {
    e.push({ OR: [{ userName: { contains: f.usuario, mode: 'insensitive' } }, { email: { contains: f.usuario, mode: 'insensitive' } }] });
  }
  if (f.de) e.push({ loginAt: { gte: f.de } });
  if (f.ate) e.push({ loginAt: { lt: somaDias(f.ate, 1) } });

  const hoje = inicioDoDia(diaBrasilia(agora))!;
  const seteDias = somaDias(hoje, -6); // hoje e os 6 dias anteriores
  const semFalha: Prisma.AccessLogWhereInput = { outcome: { not: 'falha' } };
  const falhaRecente: Prisma.AccessLogWhereInput = { outcome: 'falha', loginAt: { gte: seteDias } };

  const [lista, total, online, deHoje, de7, falhas7, ultimasFalhas] = await Promise.all([
    prisma.accessLog.findMany({
      where: { AND: e }, orderBy: [{ loginAt: 'desc' }, { id: 'desc' }], take: f.limite,
      include: { screens: { orderBy: { id: 'asc' } } },
    }),
    prisma.accessLog.count({ where: { AND: e } }),
    prisma.accessLog.findMany({
      where: { outcome: 'em_uso', lastSeenAt: { gte: new Date(agora.getTime() - ONLINE_MS) } }, orderBy: { lastSeenAt: 'desc' },
    }),
    prisma.accessLog.count({ where: { ...semFalha, loginAt: { gte: hoje } } }),
    prisma.accessLog.count({ where: { ...semFalha, loginAt: { gte: seteDias } } }),
    prisma.accessLog.count({ where: falhaRecente }),
    prisma.accessLog.findMany({ where: falhaRecente, orderBy: { loginAt: 'desc' }, take: 10 }),
  ]);

  // a mesma pessoa em dois aparelhos aparece uma vez
  const pessoas = new Map<string, { pessoa: string; email: string; ultimaAtividade: string | null }>();
  for (const r of online) {
    const chave = r.userId ?? r.email;
    if (!pessoas.has(chave)) pessoas.set(chave, { pessoa: r.userName, email: r.email, ultimaAtividade: dataHoraBrasilia(r.lastSeenAt) });
  }

  return {
    geradoEm: dataHoraBrasilia(agora),
    horarios: `Brasília (${FUSO})`,
    regras: {
      online: `deu sinal nos últimos ${ONLINE_MS / 60_000} minutos`,
      inatividadeMinutos: inatividadeMin(),
      guardaMeses: retencaoMeses(),
    },
    resumo: {
      onlineAgora: Array.from(pessoas.values()),
      acessosHoje: deHoje,
      acessosUltimos7Dias: de7,
      tentativasFalhasUltimos7Dias: falhas7,
      ultimasTentativasFalhas: ultimasFalhas.map((r) => ({
        email: r.email, horario: dataHoraBrasilia(r.loginAt), dispositivo: r.device, ip: r.ip,
      })),
    },
    filtros: {
      usuario: f.usuario || null, de: f.de ? diaBrasilia(f.de) : null, ate: f.ate ? diaBrasilia(f.ate) : null, limite: f.limite,
    },
    totalEncontrado: total,
    acessos: lista.map((r) => descreverAcesso(r, agora)),
  };
}
