// Liga a Auditoria por secretaria às fases dos problemas: o que acontece numa cobrança muda
// (ou só registra) a fase do problema que ela trata. É chamado pelas próprias operações da
// auditoria, para valer em qualquer tela. Não importa nada delas (evita dependência em círculo).
import type { DbPrefeitura } from '@/lib/financas/db';
import { ultimoDesfazivel, type Acao, type Dados } from '@/lib/problemas/modelo';
import { CODIGO_ENCAMINHADO } from './faixas';
import { garantirProblema, lerProblema, origemDoPerfil, registrarAcao, type Problema } from './problemas';

/** Data no calendário de Brasília, no formato do modelo (AAAA-MM-DD). */
export const diaDe = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

export interface PontoLigado {
  id: number; orgaoCod: string; orgaoNome: string; titulo: string; baseLegal: string; origem: string; origemRef: string;
  prazo: Date | null; criadoPorPerfil: string; status: string;
}

/** Riscos da tela Hoje e apontamentos usam a própria chave; os demais pontos, o número do ponto. */
export const chaveDoPonto = (p: { id: number; origemRef: string }) => (/^(hoje:|apontamento:)/.test(p.origemRef) ? p.origemRef : `ponto:${p.id}`);

/** Para quem o pedido foi: o nome do responsável cadastrado, quando há, e a secretaria. */
export async function quemResponde(db: DbPrefeitura, orgaoCod: string, orgaoNome: string) {
  const r = await db.responsavelSecretaria.findFirst({ where: { orgaoCod } });
  return r ? `${r.nome} · ${orgaoNome}` : orgaoNome;
}

export const foiLevadoAoControlador = async (db: DbPrefeitura, chave: string) =>
  !!(await db.apontamento.findFirst({ where: { chaveUnica: `${CODIGO_ENCAMINHADO}:${chave}` } }));

const emDecisao = (p: Problema) => p.estado.fase === 'decidido' || p.estado.fase === 'em_acao';
const antesDaDecisao = (p: Problema) => p.estado.fase === 'levantado' || p.estado.fase === 'em_analise';

export async function mudar(db: DbPrefeitura, chave: string, acao: Exclude<Acao, 'levantar'>, dados: Dados) {
  return registrarAcao(db, chave, acao, dados);
}

/** Uma cobrança nova: o problema passa a "Em análise", aguardando a secretaria. */
export async function aoCriarPonto(db: DbPrefeitura, ponto: PontoLigado, por: string, agora = new Date()) {
  const chave = chaveDoPonto(ponto);
  const ap = chave.startsWith('apontamento:') ? await db.apontamento.findFirst({ where: { id: Number(chave.slice(12)) }, select: { gravidade: true } }) : null;
  let pb = await garantirProblema(db, {
    chave, titulo: ponto.titulo, gravidade: ap?.gravidade === 'grave' ? 'grave' : 'atencao', baseLegal: ponto.baseLegal,
    // sugestões e apontamentos nascem de regra; o ponto aberto à mão é de quem o abriu
    origem: ponto.origem === 'manual' ? origemDoPerfil(ponto.criadoPorPerfil) : 'sistema',
    data: diaDe(agora), quem: ponto.origem === 'manual' ? por : 'Sistema', texto: 'Ponto levantado.',
  });
  const base = { data: diaDe(agora), quem: por };
  // o número continuou ruim depois de resolvido: o mesmo problema volta, com o histórico inteiro
  if (pb.estado.fase === 'resolvido') pb = await mudar(db, chave, 'reabrir', { ...base, texto: 'Reaberto por uma nova cobrança.' });
  await mudar(db, chave, 'analisar', {
    ...base, texto: `Explicação pedida. Cobrança #${ponto.id}.`,
    responsavel: await quemResponde(db, ponto.orgaoCod, ponto.orgaoNome), prazo: ponto.prazo ? diaDe(ponto.prazo) : '',
  });
}

/** Resposta da secretaria, nova cobrança ou anotação. */
export async function aoRegistrarEvento(
  db: DbPrefeitura, ponto: PontoLigado, e: { tipo: 'resposta' | 'cobranca' | 'nota'; texto: string; por: string; novoPrazo?: Date | null }, agora = new Date(),
) {
  const chave = chaveDoPonto(ponto);
  const pb = await lerProblema(db, chave);
  if (!pb || pb.estado.fase === 'resolvido') return;
  const base = { data: diaDe(agora), quem: e.por };
  if (e.tipo === 'resposta') {
    // depois da decisão, a primeira resposta é a ciência (Em ação); antes dela, continua em análise
    if (emDecisao(pb)) await mudar(db, chave, 'ciencia', { ...base, texto: `Resposta da secretaria: ${e.texto}` });
    else await mudar(db, chave, 'analisar', { ...base, texto: `Resposta da secretaria: ${e.texto}`, onde: `resposta de ${ponto.orgaoNome} recebida, aguardando avaliação` });
  } else if (e.tipo === 'cobranca' && pb.estado.fase === 'em_analise') {
    const prazo = e.novoPrazo ?? ponto.prazo;
    await mudar(db, chave, 'analisar', {
      ...base, texto: `Nova cobrança: ${e.texto || 'sem observação'}`,
      responsavel: await quemResponde(db, ponto.orgaoCod, ponto.orgaoNome), prazo: prazo ? diaDe(prazo) : '',
    });
  } else {
    await mudar(db, chave, 'anotar', { ...base, texto: e.texto || 'Cobrança feita.' });
  }
}

/** Chamada ANTES de gravar: não deixa encerrar por fora o que tem decisão em andamento. */
export async function conferirEncerramento(db: DbPrefeitura, ponto: PontoLigado, status: string) {
  if (status !== 'resolvido' && status !== 'cancelado') return;
  const pb = await lerProblema(db, chaveDoPonto(ponto));
  if (pb && emDecisao(pb))
    throw new Error(status === 'resolvido'
      ? 'Há decisão em andamento: o ponto só é resolvido quando a secretaria informa a conclusão e o controlador valida.'
      : 'Há decisão em andamento: desfaça a decisão antes de cancelar o ponto.');
}

/** Encerrar, cancelar ou reabrir uma cobrança. Encerrar sem decisão não resolve o problema. */
export async function aoMudarStatus(db: DbPrefeitura, ponto: PontoLigado, status: string, por: string, motivo: string, agora = new Date()) {
  const chave = chaveDoPonto(ponto);
  const pb = await lerProblema(db, chave);
  if (!pb) return;
  const base = { data: diaDe(agora), quem: por, texto: `Cobrança #${ponto.id}: ${status}${motivo ? `. ${motivo}` : ''}` };
  if (status === 'aberto' && pb.estado.fase === 'resolvido') { await mudar(db, chave, 'reabrir', base); return; }
  if (!antesDaDecisao(pb)) { if (pb.estado.fase !== 'resolvido') await mudar(db, chave, 'anotar', base); return; }
  if (status === 'cancelado') {
    if (await foiLevadoAoControlador(db, chave)) { await mudar(db, chave, 'analisar', { ...base, onde: 'na Controladoria' }); return; }
    // a cobrança cancelada era a única análise: volta a "Levantado" (acrescentando ao histórico)
    const i = ultimoDesfazivel(pb.historico);
    if (i >= 0 && pb.historico[i].acao === 'analisar' && pb.historico[i].antes?.fase === 'levantado') { await mudar(db, chave, 'desfazer', base); return; }
  }
  if (status === 'resolvido' || status === 'cancelado')
    await mudar(db, chave, 'analisar', { ...base, onde: `cobrança ${status === 'resolvido' ? 'encerrada' : 'cancelada'}, falta decidir` });
  else await mudar(db, chave, 'anotar', base);
}

/** A Controladoria classificou um apontamento: fica no histórico do problema que ele trata. */
export async function aoClassificarApontamento(
  db: DbPrefeitura, apontamento: { id: number; chaveUnica: string }, status: string, nota: string, por: string, agora = new Date(),
) {
  const chave = apontamento.chaveUnica.startsWith(`${CODIGO_ENCAMINHADO}:`) ? apontamento.chaveUnica.slice(CODIGO_ENCAMINHADO.length + 1) : `apontamento:${apontamento.id}`;
  const pb = await lerProblema(db, chave);
  if (!pb || pb.estado.fase === 'resolvido') return;
  const rotulo = status === 'para_analise' ? 'para análise' : status;
  const dados = { data: diaDe(agora), quem: por, texto: `Controladoria classificou como ${rotulo}${nota ? `: ${nota}` : ''}.` };
  // antes da decisão, o assunto continua em análise; depois dela, a classificação só fica registrada
  await mudar(db, chave, antesDaDecisao(pb) ? 'analisar' : 'anotar', { ...dados, onde: `classificado como ${rotulo}, falta decidir` });
}
