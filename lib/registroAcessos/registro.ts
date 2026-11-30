// Gravação do registro de acessos. Regra principal: NADA aqui pode impedir alguém de entrar ou de usar
// o sistema. As funções "registrar..." engolem o próprio erro e não esperam o banco por mais de LIMITE_MS.
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import {
  cabecalho, corteDeRetencao, emailDaTentativa, inatividadeMin, ipDoPedido, resumoDoAparelho, type Cabecalhos, type Tela,
} from './regras';

const LIMITE_MS = 1500;
/** A mesma tela repetida neste intervalo conta uma vez (recarga, efeito duplicado). */
const REPETICAO_MS = 10_000;

export const novaChaveDeSessao = () => randomUUID();

export async function semAtrapalhar(oQue: string, tarefa: () => Promise<unknown>, limite = LIMITE_MS): Promise<void> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const avisar = (e: unknown) => {
    // só o tipo do erro: a mensagem do banco pode repetir os dados gravados
    const erro = e as { code?: string; name?: string };
    console.warn(`[registro de acessos] falha ao ${oQue}: ${erro?.code || erro?.name || 'erro'}`);
  };
  try {
    await Promise.race([
      Promise.resolve().then(tarefa).catch(avisar),
      new Promise<void>((ok) => { relogio = setTimeout(ok, limite); }),
    ]);
  } catch (e) {
    avisar(e);
  } finally {
    if (relogio) clearTimeout(relogio);
  }
}

const origemDoPedido = (h: Cabecalhos) => ({ ip: ipDoPedido(h), device: resumoDoAparelho(cabecalho(h, 'user-agent')) });

/** Encerra por inatividade o que passou do limite. A saída é a última atividade. */
export async function encerrarInativas(agora = new Date(), sessionKey?: string): Promise<void> {
  const corte = new Date(agora.getTime() - inatividadeMin() * 60_000);
  const vencidas = await prisma.accessLog.findMany({
    where: { outcome: 'em_uso', lastSeenAt: { lt: corte }, ...(sessionKey ? { sessionKey } : {}) },
    select: { id: true, lastSeenAt: true },
  });
  for (const v of vencidas) {
    // confere de novo na gravação: um sinal pode ter chegado entre a busca e agora
    await prisma.accessLog.updateMany({
      where: { id: v.id, outcome: 'em_uso', lastSeenAt: v.lastSeenAt },
      data: { outcome: 'inatividade', logoutAt: v.lastSeenAt, openKey: null },
    });
  }
}

let ultimaLimpeza = 0;

/** Apaga o que passou do prazo de guarda (no máximo uma vez por dia, a não ser que "sempre"). */
export async function aplicarRetencao(agora = new Date(), sempre = false): Promise<void> {
  if (!sempre && agora.getTime() - ultimaLimpeza < 86_400_000) return;
  await prisma.accessLog.deleteMany({ where: { loginAt: { lt: corteDeRetencao(agora) } } });
  ultimaLimpeza = agora.getTime();
}

export function registrarEntrada(
  dados: { sessionKey: string; userId: string; userName: string; email: string }, headers: Cabecalhos,
) {
  return semAtrapalhar('registrar a entrada', async () => {
    const agora = new Date();
    await prisma.accessLog.create({
      data: { ...dados, openKey: dados.sessionKey, loginAt: agora, lastSeenAt: agora, ...origemDoPedido(headers) },
    });
    await aplicarRetencao(agora);
  });
}

/** Senha errada, e-mail desconhecido ou usuário inativo. A senha nunca chega aqui. */
export function registrarFalha(emailDigitado: unknown, headers: Cabecalhos, usuario?: { id: string; nome: string } | null) {
  return semAtrapalhar('registrar uma tentativa falha', async () => {
    const agora = new Date();
    await prisma.accessLog.create({
      data: {
        sessionKey: novaChaveDeSessao(), userId: usuario?.id ?? null, userName: usuario?.nome ?? '',
        email: emailDaTentativa(emailDigitado), loginAt: agora, lastSeenAt: agora, outcome: 'falha', ...origemDoPedido(headers),
      },
    });
    await aplicarRetencao(agora);
  });
}

export function registrarSaida(sessionKey: string) {
  return semAtrapalhar('registrar a saída', async () => {
    const agora = new Date();
    // quem já estava parado além do limite continua como "inatividade"
    await encerrarInativas(agora, sessionKey);
    await prisma.accessLog.updateMany({
      where: { openKey: sessionKey },
      data: { outcome: 'saiu', logoutAt: agora, lastSeenAt: agora, openKey: null },
    });
  });
}

export interface Atividade { sessionKey: string; userId: string; userName: string; email: string }

/** Atualiza a última atividade e devolve a linha aberta. Depois de uma saída por inatividade, abre uma linha "retorno". */
async function marcarAtividade(a: Atividade, headers: Cabecalhos, agora: Date): Promise<string | null> {
  await encerrarInativas(agora, a.sessionKey);
  const aberta = await prisma.accessLog.findUnique({ where: { openKey: a.sessionKey }, select: { id: true } });
  if (aberta) {
    await prisma.accessLog.updateMany({ where: { id: aberta.id, outcome: 'em_uso' }, data: { lastSeenAt: agora } });
    return aberta.id;
  }
  const ultima = await prisma.accessLog.findFirst({
    where: { sessionKey: a.sessionKey }, orderBy: { loginAt: 'desc' }, select: { outcome: true, logoutAt: true },
  });
  // um sinal atrasado, que chega junto com o "Sair", não reabre a sessão. A chave "anterior:" (quem já estava
  // logado antes deste registro) é a mesma em todos os aparelhos da pessoa, então nela a trava dura só 1 minuto.
  const acabouDeSair = ultima?.outcome === 'saiu'
    && (!a.sessionKey.startsWith('anterior:') || agora.getTime() - (ultima.logoutAt?.getTime() ?? 0) < 60_000);
  if (acabouDeSair) return null;
  try {
    const nova = await prisma.accessLog.create({
      data: { ...a, openKey: a.sessionKey, origin: 'retorno', loginAt: agora, lastSeenAt: agora, ...origemDoPedido(headers) },
      select: { id: true },
    });
    return nova.id;
  } catch (e) {
    if ((e as { code?: string }).code !== 'P2002') throw e;
    // outra aba abriu a linha ao mesmo tempo
    return (await prisma.accessLog.findUnique({ where: { openKey: a.sessionKey }, select: { id: true } }))?.id ?? null;
  }
}

/** Sinal da aba aberta e, quando houver, a tela que a pessoa abriu. */
export function registrarAtividade(a: Atividade, headers: Cabecalhos, tela?: Tela | null) {
  return semAtrapalhar('registrar atividade', async () => {
    const agora = new Date();
    const id = await marcarAtividade(a, headers, agora);
    if (!id || !tela) return;
    const anterior = await prisma.accessLogScreen.findFirst({ where: { accessLogId: id }, orderBy: { id: 'desc' } });
    if (anterior && anterior.module === tela.modulo && anterior.screen === tela.tela
      && agora.getTime() - anterior.openedAt.getTime() < REPETICAO_MS) return;
    await prisma.accessLogScreen.create({ data: { accessLogId: id, module: tela.modulo, screen: tela.tela, openedAt: agora } });
  });
}

/** Dados da sessão logada para o registro, ou null. */
export function atividadeDaSessao(sessao: unknown): Atividade | null {
  const u = (sessao as { user?: { id?: string; acessoChave?: string; name?: string | null; email?: string | null } } | null)?.user;
  if (!u?.id || !u.acessoChave) return null;
  return { sessionKey: u.acessoChave, userId: u.id, userName: u.name ?? '', email: u.email ?? '' };
}
