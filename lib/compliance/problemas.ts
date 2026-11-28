// Guarda no banco a origem, a fase e o histórico dos problemas do Compliance.
// As regras de mudança de fase estão em lib/problemas/modelo.ts. Sem conferência de login aqui:
// quem chama (server actions) confere a permissão.
import type { DbPrefeitura } from '@/lib/financas/db';
import {
  aplicar, desfazer, levantar, type Acao, type Dados, type Estado, type Evento, type Fase, type Gravidade, type Origem, type Situacao,
} from '@/lib/problemas/modelo';

/** Quem levantou um ponto aberto à mão, conforme o perfil de quem abriu. */
export function origemDoPerfil(perfil: string): Origem {
  if (perfil === 'secretaria') return 'gestor';
  if (['prefeito', 'vice_prefeito', 'assessor_governanca'].includes(perfil)) return 'gabinete';
  return 'controladoria';
}

export interface Problema extends Situacao {
  chave: string;
  titulo: string;
  gravidade: Gravidade;
  origem: Origem;
  baseLegal: string;
}

export interface NovoProblema {
  chave: string;
  titulo: string;
  gravidade: Gravidade;
  origem: Origem;
  baseLegal?: string;
  data: string;
  quem: string;
  texto: string;
}

const estadoDe = (l: any): Estado => ({
  fase: l.fase as Fase, responsavel: l.responsavel, prazo: l.prazo, onde: l.onde, concluido: l.concluido,
  validadoPor: l.validadoPor, resolvidoEm: l.resolvidoEm,
});

const eventoDe = (e: any): Evento => ({
  data: e.data, quem: e.quem, acao: e.acao as Acao, de: (e.de ?? null) as Fase | null, para: e.para as Fase, texto: e.texto,
  antes: e.antes ? (JSON.parse(e.antes) as Estado) : null,
});

const linhaDoEvento = (e: Evento, problemaId: number) => ({
  prefeituraId: '', // o cliente da prefeitura preenche
  problemaId, data: e.data, quem: e.quem, acao: e.acao, de: e.de, para: e.para, texto: e.texto,
  antes: e.antes ? JSON.stringify(e.antes) : null,
});

async function montar(db: DbPrefeitura, linhas: any[]): Promise<Problema[]> {
  if (!linhas.length) return [];
  const eventos = await db.problemaEvento.findMany({ where: { problemaId: { in: linhas.map((l) => l.id) } }, orderBy: { id: 'asc' } });
  return linhas.map((l) => ({
    chave: l.chave, titulo: l.titulo, gravidade: l.gravidade as Gravidade, origem: l.origem as Origem, baseLegal: l.baseLegal,
    estado: estadoDe(l), historico: eventos.filter((e: any) => e.problemaId === l.id).map(eventoDe),
  }));
}

export async function lerProblemas(db: DbPrefeitura, chaves?: string[]): Promise<Problema[]> {
  return montar(db, await db.problemaCompliance.findMany({ where: chaves ? { chave: { in: chaves } } : {}, orderBy: { id: 'asc' } }));
}

export async function lerProblema(db: DbPrefeitura, chave: string): Promise<Problema | null> {
  return (await lerProblemas(db, [chave]))[0] ?? null;
}

/**
 * Registra o problema na primeira vez em que ele aparece. Chamar de novo não muda nada:
 * a data em que foi levantado e a origem são as da primeira vez.
 */
export async function garantirProblema(db: DbPrefeitura, novo: NovoProblema): Promise<Problema> {
  const ja = await lerProblema(db, novo.chave);
  if (ja) return ja;
  const s = levantar({ data: novo.data, quem: novo.quem, texto: novo.texto });
  try {
    await db.$transaction(async (tx) => {
      const l = await tx.problemaCompliance.create({
        data: {
          prefeituraId: '', chave: novo.chave, titulo: novo.titulo, gravidade: novo.gravidade, origem: novo.origem,
          baseLegal: novo.baseLegal ?? '', levantadoEm: novo.data, ...s.estado, versao: 0,
        },
      });
      await tx.problemaEvento.create({ data: linhaDoEvento(s.historico[0], l.id) });
    });
  } catch (e) {
    // dois acessos ao mesmo tempo: a chave única recusa o segundo, que usa o registro do primeiro
    if ((e as { code?: string }).code !== 'P2002') throw e;
  }
  return (await lerProblema(db, novo.chave)) as Problema;
}

/** Muda a fase (ou desfaz) e acrescenta a linha no histórico, tudo junto. */
export async function registrarAcao(db: DbPrefeitura, chave: string, acao: Exclude<Acao, 'levantar'>, dados: Dados): Promise<Problema> {
  const l = await db.problemaCompliance.findFirst({ where: { chave } });
  if (!l) throw new Error('Problema não encontrado');
  const [atual] = await montar(db, [l]);
  const depois = acao === 'desfazer' ? desfazer(atual, dados) : aplicar(atual, acao, dados);
  await db.$transaction(async (tx) => {
    const r = await tx.problemaCompliance.updateMany({ where: { id: l.id, versao: l.versao }, data: { ...depois.estado, versao: l.versao + 1 } });
    if (r.count !== 1) throw new Error('Este ponto acabou de mudar. Atualize a tela.');
    await tx.problemaEvento.create({ data: linhaDoEvento(depois.historico[depois.historico.length - 1], l.id) });
  });
  return { ...atual, ...depois };
}
