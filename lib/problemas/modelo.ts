// Modelo comum de um problema (risco, alerta, pendência, apontamento ou decisão a tomar),
// usado pelo Compliance (e preparado para a Governança): gravidade, origem, fase e histórico.
// Só regras, sem banco e sem tela.

/** Gravidade: único uso de cor para situação. Sempre com forma e texto. */
export const GRAVIDADES = {
  grave: { rotulo: 'Grave', simbolo: '■', ordem: 0 },
  atencao: { rotulo: 'Atenção', simbolo: '▲', ordem: 1 },
  em_dia: { rotulo: 'Em dia', simbolo: '●', ordem: 2 },
} as const;
export type Gravidade = keyof typeof GRAVIDADES;

/** Origem: quem levantou. Etiqueta cinza com ícone. */
export const ORIGENS = {
  sistema: { rotulo: 'Sistema', frase: 'Levantado pelo sistema' },
  gestor: { rotulo: 'Gestor', frase: 'Levantado pelo gestor' },
  gabinete: { rotulo: 'Gabinete', frase: 'Levantado pelo Gabinete' },
  controladoria: { rotulo: 'Controladoria', frase: 'Levantado pela Controladoria' },
} as const;
export type Origem = keyof typeof ORIGENS;

export const FASES = ['levantado', 'em_analise', 'decidido', 'em_acao', 'resolvido'] as const;
export type Fase = (typeof FASES)[number];
export const ROTULO_FASE: Record<Fase, string> = {
  levantado: 'Levantado', em_analise: 'Em análise', decidido: 'Decidido', em_acao: 'Em ação', resolvido: 'Resolvido',
};

export const LEGENDA = `Cor = gravidade · Ícone = quem levantou · Fase: ${FASES.map((f) => ROTULO_FASE[f]).join(' → ')}`;

/** Datas sempre como texto AAAA-MM-DD: é o que vai para o banco e para a página, sem erro de fuso. */
export interface Estado {
  fase: Fase;
  /** quem deve agir agora (quem responde a explicação, ou quem cumpre a decisão) */
  responsavel: string;
  prazo: string;
  /** onde está parado quando não há prazo: "na Controladoria", "reunião pedida ao Gabinete" */
  onde: string;
  /** o responsável disse que concluiu; falta a validação */
  concluido: boolean;
  /** quem validou e quando (só quando resolvido) */
  validadoPor: string;
  resolvidoEm: string;
}

export interface Evento {
  data: string;
  quem: string;
  acao: Acao;
  de: Fase | null;
  para: Fase;
  texto: string;
  /** situação imediatamente anterior: é o que o "Desfazer" restaura */
  antes: Estado | null;
}

export interface Situacao { estado: Estado; historico: Evento[] }

export type Acao =
  | 'levantar' | 'analisar' | 'decidir' | 'ciencia' | 'concluir' | 'validar' | 'devolver' | 'reabrir' | 'anotar' | 'desfazer';

export interface Dados {
  data: string;
  quem: string;
  texto: string;
  responsavel?: string;
  prazo?: string;
  onde?: string;
}

const VAZIO: Estado = { fase: 'levantado', responsavel: '', prazo: '', onde: '', concluido: false, validadoPor: '', resolvidoEm: '' };

function exigir(condicao: unknown, mensagem: string): asserts condicao {
  if (!condicao) throw new Error(mensagem);
}

/** Todo problema nasce em "Levantado": por regra automática, gestor, Gabinete ou Controladoria. */
export function levantar(d: Dados): Situacao {
  return {
    estado: { ...VAZIO },
    historico: [{ data: d.data, quem: d.quem, acao: 'levantar', de: null, para: 'levantado', texto: d.texto, antes: null }],
  };
}

function proximo(e: Estado, acao: Acao, d: Dados): Estado {
  if (acao !== 'anotar' && acao !== 'reabrir') exigir(e.fase !== 'resolvido', 'Este problema já está resolvido');
  switch (acao) {
    case 'analisar':
      // pedir explicação, levar ao controlador ou pedir reunião; depois da decisão, não volta atrás
      if (e.fase !== 'levantado' && e.fase !== 'em_analise') return e;
      return { ...e, fase: 'em_analise', responsavel: d.responsavel ?? '', prazo: d.prazo ?? '', onde: d.onde ?? '' };
    case 'decidir':
      // uma decisão nova substitui a anterior e recomeça o acompanhamento
      exigir(d.texto.trim() && d.responsavel && d.prazo, 'A decisão precisa de texto, responsável e prazo');
      return { ...e, fase: 'decidido', responsavel: d.responsavel, prazo: d.prazo, onde: '', concluido: false };
    case 'ciencia':
      // ciência ou atualização só tira de "Decidido"; antes da decisão, a resposta continua em análise
      return e.fase === 'decidido' ? { ...e, fase: 'em_acao' } : e;
    case 'concluir':
      exigir(e.fase === 'decidido' || e.fase === 'em_acao', 'Só se conclui o que já foi decidido');
      return { ...e, fase: 'em_acao', concluido: true };
    case 'validar':
      exigir(e.concluido, 'O responsável ainda não concluiu');
      return { ...e, fase: 'resolvido', validadoPor: d.quem, resolvidoEm: d.data };
    case 'devolver':
      exigir(e.concluido, 'Não há conclusão para devolver');
      return { ...e, concluido: false };
    case 'reabrir':
      exigir(e.fase === 'resolvido', 'Só se reabre o que está resolvido');
      return { ...VAZIO };
    case 'anotar':
      return e;
    default:
      throw new Error(`Ação desconhecida: ${acao}`);
  }
}

/** Aplica uma ação. Devolve uma situação nova: o histórico só cresce, nada é apagado nem alterado. */
export function aplicar(s: Situacao, acao: Exclude<Acao, 'levantar' | 'desfazer'>, d: Dados): Situacao {
  const estado = proximo(s.estado, acao, d);
  const evento: Evento = { data: d.data, quem: d.quem, acao, de: s.estado.fase, para: estado.fase, texto: d.texto, antes: { ...s.estado } };
  return { estado: { ...estado }, historico: [...s.historico, evento] };
}

// pedir reunião depois da decisão, ou uma nova atualização, só deixa registro: não muda a situação
const semEfeito = (e: Evento) =>
  e.acao === 'anotar' || (e.acao === 'analisar' && e.de !== 'levantado' && e.de !== 'em_analise') || (e.acao === 'ciencia' && e.de !== 'decidido');

/** Índice do último evento que mudou a situação e ainda não foi desfeito (-1 = não há). */
export function ultimoDesfazivel(historico: Evento[]): number {
  let pular = 0;
  for (let i = historico.length - 1; i >= 0; i--) {
    const e = historico[i];
    if (e.acao === 'desfazer') pular++;
    else if (semEfeito(e) || !e.antes) continue;
    else if (pular) pular--;
    else return i;
  }
  return -1;
}

/** "Desfazer": volta à situação anterior ACRESCENTANDO um registro. */
export function desfazer(s: Situacao, d: Dados): Situacao {
  const i = ultimoDesfazivel(s.historico);
  exigir(i >= 0, 'Não há o que desfazer');
  const estado = { ...(s.historico[i].antes as Estado) };
  const evento: Evento = { data: d.data, quem: d.quem, acao: 'desfazer', de: s.estado.fase, para: estado.fase, texto: d.texto, antes: { ...s.estado } };
  return { estado, historico: [...s.historico, evento] };
}

const dataBR = (iso: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const diasEntre = (de: string, ate: string) =>
  Math.round((Date.parse(`${ate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${de.slice(0, 10)}T00:00:00Z`)) / 86_400_000);

function textoPrazo(prazo: string, hoje: string): string {
  if (!prazo) return '';
  const atraso = diasEntre(prazo, hoje);
  if (atraso > 0) return ` · prazo vencido há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}`;
  return ` · prazo ${dataBR(prazo)}`;
}

/** A frase embaixo da barra de fases. `validador` é "do Gabinete" (Governança) ou "do controlador" (Compliance). */
export function fraseSituacao(s: Situacao, hoje: string, validador = 'do Gabinete'): string {
  const e = s.estado;
  if (e.fase === 'levantado') return `Levantado em ${dataBR(s.historico[0]?.data ?? '')}. Ninguém analisou ainda.`;
  if (e.fase === 'em_analise') {
    if (e.onde) return `Em análise: ${e.onde}.`;
    if (!e.responsavel) return 'Em análise.';
    const atraso = e.prazo ? diasEntre(e.prazo, hoje) : 0;
    if (atraso > 0) return `Em análise: aguardando resposta de ${e.responsavel}${textoPrazo(e.prazo, hoje)}.`;
    return `Em análise: aguardando resposta de ${e.responsavel}${e.prazo ? ` até ${dataBR(e.prazo)}` : ''}.`;
  }
  if (e.fase === 'resolvido') return `Resolvido em ${dataBR(e.resolvidoEm)}, com validação de ${e.validadoPor}.`;
  if (e.concluido) return `Concluído por ${e.responsavel}. Falta a validação ${validador}.`;
  return `${e.fase === 'decidido' ? 'Decidido: com' : 'Em ação com'} ${e.responsavel}${textoPrazo(e.prazo, hoje)}.`;
}

/** Onde o problema aparece como trabalho (Fase 3: cada problema em um lugar só). */
export type Lugar = 'riscos_e_problemas' | 'acoes_e_prazos' | 'registro';
export const lugarDaFase = (f: Fase): Lugar =>
  f === 'levantado' || f === 'em_analise' ? 'riscos_e_problemas' : f === 'resolvido' ? 'registro' : 'acoes_e_prazos';
