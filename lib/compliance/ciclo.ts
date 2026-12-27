// O que a tela Hoje e o registro da auditoria gravam sobre cada problema: registro dos riscos,
// decisão, conclusão, validação, devolução e "Desfazer". Sem conferência de login aqui:
// quem chama (server actions) confere a permissão.
import type { DbPrefeitura } from '@/lib/financas/db';
import { criarPonto, lerData } from '@/lib/financas/auditoria/acoes';
import { ultimoDesfazivel } from '@/lib/problemas/modelo';
import { CODIGO_ENCAMINHADO } from './faixas';
import { aoCriarPonto, aoMudarStatus, aoRegistrarEvento, chaveDoPonto, diaDe, mudar, quemResponde, type PontoLigado } from './ligacao';
import { garantirProblema, lerProblema, lerProblemas, type Problema } from './problemas';
import type { Risco } from './hoje';

/**
 * Registra cada risco na primeira vez em que ele aparece. Depois disso o registro continua,
 * mesmo que o número melhore. Devolve o problema de cada risco.
 */
export async function sincronizarRiscos(db: DbPrefeitura, hoje: Date, riscos: Risco[]): Promise<Map<string, Problema>> {
  const ja = new Map((await lerProblemas(db, riscos.map((r) => r.chave))).map((p) => [p.chave, p]));
  for (const r of riscos) {
    if (ja.has(r.chave)) continue;
    let pb = await garantirProblema(db, {
      chave: r.chave, titulo: r.titulo, gravidade: r.sinal, origem: 'sistema', baseLegal: r.base,
      data: diaDe(hoje), quem: 'Sistema', texto: 'Levantado pelo sistema.',
    });
    // cobrança ou encaminhamento feitos antes de existir este registro
    if (pb.estado.fase === 'levantado' && (r.cobranca || r.levado)) {
      pb = await mudar(db, r.chave, 'analisar', r.levado
        ? { data: diaDe(r.levado.em), quem: r.levado.por, texto: 'Levado ao controlador.', onde: 'na Controladoria' }
        : { data: diaDe(hoje), quem: 'Sistema', texto: `Cobrança #${r.cobranca!.pontoId} já estava aberta.`, responsavel: r.cobranca!.orgaoNome, prazo: r.cobranca!.prazo ? diaDe(r.cobranca!.prazo) : '' });
    }
    ja.set(r.chave, pb);
  }
  return ja;
}

/**
 * Cobranças abertas antes de existir o registro de fases: entram nele, com a data em que foram abertas.
 * Devolve o problema de cada chave.
 */
export async function problemasDosPontos(db: DbPrefeitura, pontos: (PontoLigado & { criadoPor: string; criadoEm: Date })[]): Promise<Map<string, Problema>> {
  const mapa = new Map((await lerProblemas(db, pontos.map(chaveDoPonto))).map((p) => [p.chave, p]));
  for (const ponto of [...pontos].sort((a, b) => a.id - b.id)) {
    const chave = chaveDoPonto(ponto);
    if (mapa.has(chave)) continue;
    await aoCriarPonto(db, ponto, ponto.criadoPor, ponto.criadoEm);
    if (ponto.status === 'respondido') await aoRegistrarEvento(db, ponto, { tipo: 'resposta', texto: 'Resposta registrada antes desta versão.', por: 'Sistema' });
    if (ponto.status === 'resolvido' || ponto.status === 'cancelado') await aoMudarStatus(db, ponto, ponto.status, 'Sistema', 'Encerrada antes desta versão.');
    mapa.set(chave, (await lerProblema(db, chave))!);
  }
  return mapa;
}

/** Cada apontamento da auditoria interna com a sua origem e fase. O encaminhado pela Hoje usa o registro do próprio risco. */
export async function problemasDosApontamentos(
  db: DbPrefeitura, apontamentos: { id: number; chaveUnica: string; regraCodigo: string; resumo: string; criadoEm: Date; gravidade?: string }[],
  regra: (codigo: string) => { titulo: string; baseLegal: string } | undefined,
): Promise<Map<number, Problema>> {
  const prefixo = `${CODIGO_ENCAMINHADO}:`;
  const chaveDe = (a: { id: number; chaveUnica: string }) => (a.chaveUnica.startsWith(prefixo) ? a.chaveUnica.slice(prefixo.length) : `apontamento:${a.id}`);
  // primeiro as cobranças já abertas: o registro nasce com o andamento delas
  const pontos = await db.pontoAuditoria.findMany({ where: { origemRef: { in: apontamentos.map(chaveDe) } } });
  await problemasDosPontos(db, pontos);
  const mapa = new Map<number, Problema>();
  for (const a of apontamentos) {
    const chave = chaveDe(a);
    const r = regra(a.regraCodigo);
    mapa.set(a.id, a.chaveUnica.startsWith(prefixo)
      ? (await lerProblema(db, chave)) ?? (await garantirProblema(db, {
        chave, titulo: a.resumo.slice(0, 200), gravidade: 'atencao', origem: 'sistema', data: diaDe(a.criadoEm), quem: 'Sistema', texto: 'Levantado pelo sistema.',
      }))
      : await garantirProblema(db, {
        chave, titulo: r?.titulo ?? a.regraCodigo, gravidade: a.gravidade === 'grave' ? 'grave' : 'atencao', origem: 'sistema', baseLegal: r?.baseLegal ?? '',
        data: diaDe(a.criadoEm), quem: 'Sistema', texto: 'Levantado pelo sistema.',
      }));
  }
  return mapa;
}

/** Um assunto resolvido volta ao trabalho, com o histórico inteiro. */
export async function reabrirProblema(db: DbPrefeitura, quem: string, hoje: Date, chave: string, motivo: string) {
  const t = motivo.trim().slice(0, 1000);
  if (!t) throw new Error('Diga por que o assunto está sendo reaberto');
  await mudar(db, chave, 'reabrir', { data: diaDe(hoje), quem, texto: t });
  // o ponto aberto à mão e o apontamento voltam também para as listas deles
  const [tipo, id] = chave.split(':');
  if (tipo === 'ponto') {
    const ponto = await db.pontoAuditoria.findFirst({ where: { id: Number(id) } });
    if (ponto) {
      await db.eventoAuditoria.create({ data: { prefeituraId: '', pontoId: ponto.id, tipo: 'status', por: quem, texto: `${ponto.status} → aberto: ${t}`, emNomeDe: '' } });
      await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { status: 'aberto', atualizadoEm: hoje } });
    }
  }
  if (tipo === 'apontamento') await db.apontamento.updateMany({ where: { id: Number(id) }, data: { status: 'para_analise' } });
}

async function exigirProblema(db: DbPrefeitura, chave: string) {
  const pb = await lerProblema(db, chave);
  if (!pb) throw new Error('Problema não encontrado. Atualize a tela.');
  return pb;
}

/** O ponto de cobrança que a secretaria enxerga para este problema (o mais recente que não foi cancelado). */
export async function pontoDoProblema(db: DbPrefeitura, chave: string) {
  const porNumero = /^ponto:(\d+)$/.exec(chave);
  if (porNumero) return db.pontoAuditoria.findFirst({ where: { id: Number(porNumero[1]) } });
  return db.pontoAuditoria.findFirst({ where: { origemRef: chave, status: { not: 'cancelado' } }, orderBy: { id: 'desc' } });
}

const evento = (db: DbPrefeitura, pontoId: number, tipo: string, por: string, texto: string, emNomeDe = '') =>
  db.eventoAuditoria.create({ data: { prefeituraId: '', pontoId, tipo, por, texto, emNomeDe } });

const curto = (s: string, n: number) => s.trim().slice(0, n);

/** "Registrar decisão": texto, secretaria responsável e prazo. A secretaria passa a ver no seu ponto. */
export async function registrarDecisao(
  db: DbPrefeitura, autor: { nome: string; perfil: string }, hoje: Date, chave: string, d: { texto: string; orgaoCod: string; prazo: string },
) {
  const pb = await exigirProblema(db, chave);
  const texto = curto(d.texto, 1000);
  const prazo = lerData(d.prazo);
  if (!texto || !prazo) throw new Error('A decisão precisa de texto, responsável e prazo');
  if (diaDe(prazo) < diaDe(hoje)) throw new Error('O prazo não pode ser anterior a hoje');
  if (pb.estado.fase === 'resolvido') throw new Error('Este problema já está resolvido');

  let ponto = await pontoDoProblema(db, chave);
  const orgaoCod = d.orgaoCod || ponto?.orgaoCod || '';
  if (!orgaoCod) throw new Error('Escolha a secretaria responsável');
  if (ponto && ponto.orgaoCod !== orgaoCod && chave.startsWith('ponto:')) throw new Error('Este ponto é de outra secretaria');
  if (!ponto || ponto.orgaoCod !== orgaoCod || ponto.status === 'resolvido') {
    ponto = await criarPonto(db, autor.nome, {
      orgaoCod, titulo: pb.titulo, descricao: texto, baseLegal: pb.baseLegal, prazo,
      origem: chave.startsWith('apontamento:') ? 'apontamento' : 'sugestao', origemRef: chave, perfil: autor.perfil, daDecisao: true,
    });
  }
  await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { prazo, status: 'aberto', atualizadoEm: hoje } });
  const responsavel = await quemResponde(db, ponto.orgaoCod, ponto.orgaoNome);
  await evento(db, ponto.id, 'decisao', autor.nome, `${texto} Responsável: ${responsavel}. Prazo: ${prazo.toLocaleDateString('pt-BR')}.`);
  await mudar(db, chave, 'decidir', { data: diaDe(hoje), quem: autor.nome, texto, responsavel, prazo: diaDe(prazo) });
}

/** O responsável informa que concluiu. Só resolve depois da validação do controlador. */
export async function informarConclusao(db: DbPrefeitura, quem: string, hoje: Date, chave: string, texto: string, emNomeDe = '') {
  const t = curto(texto, 2000);
  if (!t) throw new Error('Escreva o que foi feito');
  const pb = await exigirProblema(db, chave);
  if (pb.estado.concluido) throw new Error('A conclusão já foi informada e aguarda a validação');
  await mudar(db, chave, 'concluir', { data: diaDe(hoje), quem, texto: t });
  const ponto = await pontoDoProblema(db, chave);
  if (ponto) {
    await evento(db, ponto.id, 'conclusao', quem, t, emNomeDe);
    await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { status: 'respondido', atualizadoEm: hoje } });
  }
}

/** A secretaria só conclui o que é dela. */
export async function concluirComoSecretaria(db: DbPrefeitura, u: { nome: string; orgaoCod: string }, hoje: Date, pontoId: number, texto: string) {
  if (!u.orgaoCod) throw new Error('Usuário sem secretaria definida');
  const ponto = await db.pontoAuditoria.findFirst({ where: { id: pontoId, orgaoCod: u.orgaoCod } });
  if (!ponto) throw new Error('Ponto não encontrado');
  if (ponto.status !== 'aberto' && ponto.status !== 'respondido') throw new Error('Este ponto já foi encerrado');
  const chave = chaveDoPonto(ponto);
  if ((await pontoDoProblema(db, chave))?.id !== ponto.id) throw new Error('Há um ponto mais novo sobre este assunto');
  await informarConclusao(db, u.nome, hoje, chave, texto, `${u.nome} · pelo sistema`);
}

/** Validação do controlador: leva a "Resolvido" e encerra a cobrança. */
export async function validarConclusao(db: DbPrefeitura, quem: string, hoje: Date, chave: string, comprovacao: string) {
  const t = curto(comprovacao, 1000);
  if (!t) throw new Error('Diga o que comprovou a solução');
  await mudar(db, chave, 'validar', { data: diaDe(hoje), quem, texto: t });
  const ponto = await pontoDoProblema(db, chave);
  if (ponto && ponto.status !== 'resolvido') {
    await evento(db, ponto.id, 'status', quem, `${ponto.status} → resolvido: ${t}`);
    await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { status: 'resolvido', atualizadoEm: hoje } });
  }
}

/** O controlador não aceita a conclusão: volta para a secretaria. */
export async function devolverConclusao(db: DbPrefeitura, quem: string, hoje: Date, chave: string, motivo: string) {
  const t = curto(motivo, 1000);
  if (!t) throw new Error('Diga o que falta');
  await mudar(db, chave, 'devolver', { data: diaDe(hoje), quem, texto: t });
  const ponto = await pontoDoProblema(db, chave);
  if (ponto) {
    await evento(db, ponto.id, 'cobranca', quem, `Conclusão devolvida: ${t}`);
    await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { status: 'aberto', atualizadoEm: hoje } });
  }
}

/** Só dá para desfazer a decisão que ainda não recebeu ciência nem atualização. */
export const podeDesfazerDecisao = (pb: Problema) => {
  const i = ultimoDesfazivel(pb.historico);
  return pb.estado.fase === 'decidido' && i >= 0 && pb.historico[i].acao === 'decidir';
};

export async function desfazerDecisao(db: DbPrefeitura, quem: string, hoje: Date, chave: string) {
  const pb = await exigirProblema(db, chave);
  if (!podeDesfazerDecisao(pb)) throw new Error('Só se desfaz uma decisão que ainda não teve ciência');
  await mudar(db, chave, 'desfazer', { data: diaDe(hoje), quem, texto: 'Decisão desfeita.' });
  const ponto = await pontoDoProblema(db, chave);
  if (!ponto) return;
  await evento(db, ponto.id, 'decisao', quem, 'Decisão desfeita.');
  const eventos = await db.eventoAuditoria.findMany({ where: { pontoId: ponto.id } });
  // a cobrança que só existia para a decisão deixa de valer; a que já existia volta ao prazo anterior
  if (!chave.startsWith('ponto:') && eventos.every((e: { tipo: string }) => e.tipo === 'criado' || e.tipo === 'decisao')) {
    await evento(db, ponto.id, 'status', quem, `${ponto.status} → cancelado: decisão desfeita`);
    await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { status: 'cancelado', atualizadoEm: hoje } });
  } else {
    const anterior = (await lerProblema(db, chave))!.estado.prazo;
    await db.pontoAuditoria.updateMany({ where: { id: ponto.id }, data: { prazo: anterior ? lerData(anterior) : ponto.prazo, atualizadoEm: hoje } });
  }
}
