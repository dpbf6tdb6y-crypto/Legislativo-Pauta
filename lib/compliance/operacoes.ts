// O que os botões da tela "Hoje" e da tela de parâmetros gravam. Sem conferência de login aqui:
// quem chama (server actions) confere a permissão. O texto da cobrança vem do risco calculado no
// servidor, nunca do formulário.
import type { DbPrefeitura } from '@/lib/financas/db';
import { criarPonto, lerData, mudarStatus } from '@/lib/financas/auditoria/acoes';
import { chaveEncaminhado, getParametros, getRiscos, type Risco } from './hoje';
import { sincronizarRiscos } from './ciclo';
import { diaDe, mudar } from './ligacao';
import { assinaturaCaixa, CODIGO_ENCAMINHADO, DEFINICOES_PARAMETROS } from './faixas';
import { chaveSecretaria, LISTA_ASSUNTOS } from './assuntos';
import { carregarExecucao, carregarReceita } from '@/lib/financas/painel/carregar';
import { pagoContraReceita } from '@/lib/financas/painel/fiscal';

export interface Autor { nome: string; perfil: string; cargo: string }

async function riscoAtual(db: DbPrefeitura, hoje: Date, chave: string): Promise<Risco> {
  const r = (await getRiscos(db, hoje)).riscos.find((x) => x.chave === chave);
  if (!r) throw new Error('Este ponto não está mais na lista. Atualize a tela.');
  return r;
}

const textoDoRisco = (r: Risco) => `${r.detalhe}\nO que o Tribunal pode apontar: ${r.tribunal}\nO que fazer: ${r.fazer}`;

/** "Pedir explicação": cria a cobrança no mesmo fluxo da Auditoria por secretaria. */
export async function pedirExplicacao(db: DbPrefeitura, autor: Autor, hoje: Date, chave: string, orgaoCodEscolhido: string) {
  const r = await riscoAtual(db, hoje, chave);
  if (r.cobranca) return { id: r.cobranca.pontoId };
  const orgaoCod = r.secretaria?.orgaoCod ?? orgaoCodEscolhido;
  if (!orgaoCod) throw new Error('Escolha a secretaria que vai responder');
  const { parametros } = await getParametros(db);
  const prazo = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + parametros.cobrancaPrazoDias, 12);
  await sincronizarRiscos(db, hoje, [r]);
  return criarPonto(db, autor.nome, {
    orgaoCod, titulo: r.titulo, descricao: textoDoRisco(r), baseLegal: r.base, prazo,
    origem: chave.startsWith('apontamento:') ? 'apontamento' : 'sugestao', origemRef: chave, perfil: autor.perfil,
  });
}

/** "Desfazer": cancela a cobrança (o histórico fica). Só a que saiu da tela Hoje e ainda não foi respondida. */
export async function desfazerCobranca(db: DbPrefeitura, autor: Autor, pontoId: number) {
  const p = await db.pontoAuditoria.findFirst({ where: { id: pontoId }, include: { eventos: { select: { tipo: true } } } });
  if (!p) throw new Error('Cobrança não encontrada');
  if (!/^(hoje:|apontamento:)/.test(p.origemRef)) throw new Error('Esta cobrança não saiu da tela Hoje');
  if (p.status !== 'aberto' || p.eventos.some((e) => e.tipo === 'resposta')) throw new Error('A secretaria já respondeu: encerre pela Auditoria por secretaria');
  await mudarStatus(db, autor.nome, p.id, 'cancelado', 'Desfeita por quem pediu, na tela Hoje');
}

/** "Levar ao controlador": apontamento manual "para análise", identificado como encaminhado por quem clicou. */
export async function levarAoControlador(db: DbPrefeitura, prefeituraId: string, autor: Autor, hoje: Date, chave: string) {
  const r = await riscoAtual(db, hoje, chave);
  const chaveUnica = chaveEncaminhado(chave);
  const ja = await db.apontamento.findFirst({ where: { chaveUnica } });
  let pb = (await sincronizarRiscos(db, hoje, [r])).get(chave)!;
  // já está com a Controladoria; um assunto reaberto pode ser levado de novo, no mesmo apontamento
  if (ja && pb.estado.fase !== 'levantado') return ja;
  const base = { data: diaDe(hoje), quem: autor.nome };
  if (pb.estado.fase === 'resolvido') pb = await mudar(db, chave, 'reabrir', { ...base, texto: 'Reaberto ao ser levado ao controlador.' });
  if (ja) await db.apontamento.updateMany({ where: { id: ja.id }, data: { status: 'para_analise' } });
  const apontamento = ja ?? await db.apontamento.create({
    data: {
      prefeituraId, regraCodigo: CODIGO_ENCAMINHADO, chaveUnica, entidade: 'indicador', entidadeId: chave.slice(0, 120),
      resumo: `${r.titulo}. ${textoDoRisco(r)}\nBase legal: ${r.base}\nEncaminhado por ${autor.nome} (${autor.cargo}) em ${hoje.toLocaleDateString('pt-BR')}.`.slice(0, 3000),
      valorEncontrado: `${autor.nome} (${autor.cargo})`,
    },
  });
  // depois da decisão, o encaminhamento só fica registrado: a fase não volta
  await mudar(db, chave, 'analisar', { ...base, texto: `Levado ao controlador por ${autor.nome} (${autor.cargo}).`, onde: 'na Controladoria' });
  return apontamento;
}

// ---------------------------------------------------------------- parâmetros, prazos e comprovação (controlador)

async function gravar(db: DbPrefeitura, prefeituraId: string, por: string, chave: string, valor: string) {
  await db.parametroCompliance.upsert({
    where: { prefeituraId_chave: { prefeituraId, chave } },
    create: { prefeituraId, chave, valor, alteradoPor: por },
    update: { valor, alteradoPor: por, alteradoEm: new Date() },
  });
}

/** Campo vazio volta ao padrão. Valor fora da faixa é recusado antes de gravar qualquer coisa. */
export async function salvarParametros(db: DbPrefeitura, prefeituraId: string, por: string, campos: (chave: string) => string) {
  const novos = DEFINICOES_PARAMETROS.map((d) => {
    const txt = campos(d.chave).trim().replace(',', '.');
    const n = Number(txt);
    if (txt !== '' && !(Number.isFinite(n) && n >= d.min && n <= d.max)) throw new Error(`Valor inválido em "${d.rotulo}"`);
    return [d.chave, txt] as const;
  });
  for (const [chave, valor] of novos) await gravar(db, prefeituraId, por, chave, valor);
}

export async function salvarSecretariasDosAssuntos(db: DbPrefeitura, prefeituraId: string, por: string, campos: (chave: string) => string) {
  for (const a of LISTA_ASSUNTOS) {
    const cod = campos(chaveSecretaria(a)).trim();
    if (cod && !/^\d{1,6}$/.test(cod)) throw new Error('Secretaria inválida');
    await gravar(db, prefeituraId, por, chaveSecretaria(a), cod);
  }
}

export async function criarPrazoTribunal(db: DbPrefeitura, prefeituraId: string, por: string, d: { data: string; titulo: string; detalhe: string; baseLegal: string }) {
  const quando = lerData(d.data);
  const titulo = d.titulo.trim().slice(0, 200);
  if (!quando || !titulo) throw new Error('Informe a data e o nome do prazo');
  await db.prazoTribunal.create({ data: { prefeituraId, data: quando, titulo, detalhe: d.detalhe.trim().slice(0, 500), baseLegal: d.baseLegal.trim().slice(0, 200), criadoPor: por } });
}

export async function excluirPrazoTribunal(db: DbPrefeitura, id: number) {
  await db.prazoTribunal.deleteMany({ where: { id } });
}

/** O controlador atesta o caixa por fonte. Vale só para os números de receita e pago deste momento. */
export async function comprovarCaixa(db: DbPrefeitura, prefeituraId: string, por: string, hoje: Date, justificativa: string, assinaturaVista: string) {
  const texto = justificativa.trim().slice(0, 2000);
  if (texto.length < 20) throw new Error('Descreva o documento que comprova o caixa por fonte (pelo menos 20 caracteres)');
  const [exe, rec] = await Promise.all([carregarExecucao(db, hoje), carregarReceita(db, hoje)]);
  const pr = pagoContraReceita(exe, rec);
  if (!pr || assinaturaCaixa(pr) !== assinaturaVista) throw new Error('Os números mudaram. Atualize a tela e confira de novo.');
  await db.comprovacaoCaixa.create({ data: { prefeituraId, assinatura: assinaturaVista, justificativa: texto, por } });
}
