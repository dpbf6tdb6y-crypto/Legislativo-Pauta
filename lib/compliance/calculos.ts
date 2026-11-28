// Cálculos e textos da tela "Hoje" que não dependem de onde o dado vem (portal hoje, ERP depois).
// Funções puras, sem banco. Dinheiro em CENTAVOS (bigint); percentuais em pontos-base.
// Nada aqui diz que algo é irregular: são pontos para análise.
import { prazoRGF, prazoRREO } from '@/lib/financas/painel/fiscal';
import { diasAte } from '@/lib/financas/painel/contratos';
import type { Parametros, Sinal } from './faixas';

const DIA = 86400000;

// termos técnicos que vêm dos títulos e resumos das regras
const TERMOS: [RegExp, string][] = [
  [/restos a pagar não processados/gi, 'contas de anos anteriores ainda não entregues'],
  [/resultado primário/gi, 'meta fiscal'],
  [/\bRCL\b/g, 'receita líquida'],
  [/\bLDO\b/g, 'lei de diretrizes'],
  [/\bLOA\b/g, 'lei do orçamento'],
  [/\bMDE\b/g, 'Educação'],
  [/\bASPS\b/g, 'Saúde'],
];
export const linguagemSimples = (s: string) => TERMOS.reduce((t, [de, para]) => t.replace(de, para), s);

/** Para quem não é administrador: os avisos sobre os dados sem falar em coleta, log ou erro. */
export function confiancaSemTermosTecnicos<T extends { titulo: string; detalhe: string }>(itens: T[]): T[] {
  return itens
    .filter((i) => !/começaram e não terminaram|em andamento há muito tempo/.test(i.titulo))
    .map((i) => {
      if (i.titulo === 'A última coleta falhou') return { ...i, titulo: 'A última atualização não terminou bem', detalhe: 'Os números são os da atualização anterior.' };
      if (i.titulo === 'Nenhuma coleta concluída') return { ...i, titulo: 'Ainda não há dados', detalhe: 'Os números do painel não têm fonte ainda.' };
      if (i.titulo.startsWith('Conferência com o portal')) return { ...i, detalhe: 'Há diferença entre o portal e a soma dos lançamentos em algum mês. A confirmar com a Contabilidade.' };
      return { ...i, titulo: i.titulo.replace('não consta na coleta', 'ainda não está no sistema'), detalhe: i.detalhe.replace('A coleta diária não trouxe dados novos dessas fontes.', 'Essas fontes não tiveram atualização.') };
    });
}
const FUSO = 'America/Sao_Paulo';

/** O servidor roda em UTC: a hora da saudação e a data por extenso são as de Brasília. */
export function saudacao(agora: Date): string {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', hourCycle: 'h23', timeZone: FUSO }).format(agora).slice(0, 2));
  return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
}

export const dataPorExtenso = (d: Date) => {
  const t = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: FUSO }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter((x) => !/^(d[aeo]s?|e)$/i.test(x));
  if (!p.length) return '?';
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

/** "a", "a e b", "a, b e c" */
export function juntar(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A frase do alto da tela. `graves`: na ordem da lista de riscos; `folgados` e `apertados`: nomes curtos do termômetro. */
export function fraseResumo(e: { graves: string[]; atencao: number; folgados: string[]; apertados: string[]; temDados: boolean; resolvidos?: number }): string {
  if (!e.temDados) return 'Ainda não há dados suficientes para dizer o que o Tribunal de Contas veria hoje.';
  const partes: string[] = [];
  if (e.graves.length >= 2) partes.push(`Se o Tribunal de Contas olhasse hoje, os dois primeiros pontos seriam ${e.graves[0]} e ${e.graves[1]}.`);
  else if (e.graves.length === 1) partes.push(`Se o Tribunal de Contas olhasse hoje, o primeiro ponto seria ${e.graves[0]}.`);
  else {
    partes.push(e.resolvidos
      ? 'Não há ponto grave em aberto na lista.'
      : 'Se o Tribunal de Contas olhasse hoje, não haveria ponto grave nos números que o sistema confere.');
    if (e.atencao) partes.push(e.atencao === 1 ? 'Há 1 ponto em atenção.' : `Há ${e.atencao} pontos em atenção.`);
  }
  if (e.folgados.length) partes.push(`${maiuscula(juntar(e.folgados))} ${e.folgados.length > 1 ? 'estão folgados' : 'está com folga'}.`);
  if (e.apertados.length) partes.push(`${maiuscula(juntar(e.apertados))} ${e.apertados.length > 1 ? 'estão perto' : 'está perto'} do limite.`);
  if (e.resolvidos) partes.push(e.resolvidos === 1
    ? '1 assunto dado como resolvido ainda aparece nos números.'
    : `${e.resolvidos} assuntos dados como resolvidos ainda aparecem nos números.`);
  return partes.join(' ');
}

export function ordenarPorSinal<T extends { sinal: Sinal }>(itens: T[]): T[] {
  const peso: Record<Sinal, number> = { grave: 0, atencao: 1, folgado: 2, sem_dado: 3 };
  return itens.map((x, i) => [x, i] as const).sort((a, b) => peso[a[0].sinal] - peso[b[0].sinal] || a[1] - b[1]).map(([x]) => x);
}

// ---------------------------------------------------------------- próximos 30 dias

export interface ItemAgenda {
  /** null = item fixo, sem data */
  data: Date | null;
  dias: number | null;
  titulo: string;
  detalhe: string;
  base: string;
  href?: string;
  rotuloLink?: string;
}

const diaLocal = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diasEntre = (de: Date, ate: Date) => Math.round((diaLocal(ate).getTime() - diaLocal(de).getTime()) / DIA);

export function montarAgenda(e: {
  hoje: Date;
  rreoColetado: { ano: number; bimestre: number } | null;
  rgfColetado: { ano: number; quadrimestre: number } | null;
  /** situação do teto da Câmara, já em texto; vazio quando não há base de cálculo */
  camara: string;
  contratos: { fim: Date; valor: bigint }[]; // vigentes que vencem em até `janela` dias
  prazosTribunal: { data: Date; titulo: string; detalhe: string; baseLegal: string }[];
  temConvenios?: boolean;
  formatarValor: (v: bigint) => string;
  janela?: number;
}): ItemAgenda[] {
  const { hoje } = e;
  const janela = e.janela ?? 30;
  const itens: ItemAgenda[] = [];
  const por = (data: Date, x: Omit<ItemAgenda, 'data' | 'dias'>, ate = janela) => {
    const dias = diasEntre(hoje, data);
    if (dias >= 0 && dias <= ate) itens.push({ data, dias, ...x });
  };
  const jaTem = (ano: number, per: number, c: { ano: number; p: number } | null) => !!c && (c.ano > ano || (c.ano === ano && c.p >= per));
  const ano = hoje.getFullYear();
  for (const a of [ano - 1, ano]) {
    for (let b = 1; b <= 6; b++)
      por(prazoRREO(a, b), {
        titulo: `Publicar o relatório resumido do orçamento (RREO)`,
        detalhe: `${b}º bimestre de ${a}${jaTem(a, b, e.rreoColetado && { ano: e.rreoColetado.ano, p: e.rreoColetado.bimestre }) ? ' · já está no sistema' : ''}`,
        base: 'LRF, art. 52',
      });
    for (let q = 1; q <= 3; q++)
      por(prazoRGF(a, q), {
        titulo: 'Publicar o relatório de gestão fiscal (RGF)',
        detalhe: `${q}º quadrimestre de ${a}${jaTem(a, q, e.rgfColetado && { ano: e.rgfColetado.ano, p: e.rgfColetado.quadrimestre }) ? ' · já está no sistema' : ''}`,
        base: 'LRF, art. 55, §2º',
      });
  }
  const dia20 = new Date(ano, hoje.getMonth() + (hoje.getDate() > 20 ? 1 : 0), 20);
  por(dia20, {
    titulo: 'Repasse mensal à Câmara',
    detalhe: `Até o dia 20, conferindo o teto do ano.${e.camara ? ` ${e.camara}` : ''}`,
    base: 'CF, art. 168; art. 29-A',
  });
  if (e.contratos.length) {
    const primeiro = e.contratos.reduce((m, c) => (c.fim < m ? c.fim : m), e.contratos[0].fim);
    const quando = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + diasAte(primeiro, hoje));
    const total = e.contratos.reduce((s, c) => s + c.valor, BigInt(0));
    por(quando, {
      titulo: `${e.contratos.length === 1 ? '1 contrato vence' : `${e.contratos.length} contratos vencem`} de hoje a ${janela} dias`,
      detalhe: `${e.formatarValor(total)} em contratos. Para cada um: prorrogar, licitar de novo ou encerrar. A data é a do primeiro a vencer.`,
      base: 'Lei 14.133/2021, arts. 105 a 107',
      href: `/dashboard/fazenda/contratos?prazo=${janela}&ord=prazo&dir=asc`,
      rotuloLink: 'Ver os contratos',
    });
  }
  // o fechamento do ano aparece com antecedência de 90 dias: as providências levam tempo
  por(new Date(ano, 11, 31), {
    titulo: `Fechamento do exercício de ${ano}`,
    detalhe: 'Conferir as contas que ficarão para o ano seguinte e o dinheiro em caixa de cada fonte.',
    base: 'LRF, arts. 1º, §1º, e 42; Lei 4.320/1964, art. 36',
  }, 90);
  for (const p of e.prazosTribunal)
    por(p.data, { titulo: p.titulo, detalhe: p.detalhe || 'Prazo do Tribunal de Contas cadastrado pelo controlador.', base: p.baseLegal });
  itens.sort((a, b) => a.data!.getTime() - b.data!.getTime());
  if (!e.temConvenios)
    itens.push({ data: null, dias: null, titulo: 'Convênios: fim da vigência e prestação de contas', detalhe: 'Virá do ERP.', base: '' });
  return itens;
}

// ---------------------------------------------------------------- dinheiro parado

export interface SaldoSecretaria { orgaoCod: string; orgaoNome: string; dotAtual: bigint; empenhado: bigint }
export interface Parado extends SaldoSecretaria { saldo: bigint; empenhadoBp: bigint; atrasoBp: bigint }

/** Secretaria "parada": (% do ano decorrido − % empenhado) ≥ N pontos E saldo ≥ o mínimo. Do maior saldo para o menor. */
export function dinheiroParado(linhas: SaldoSecretaria[], tempoBp: bigint, p: Parametros): Parado[] {
  const minimo = BigInt(Math.round(p.paradoSaldoMinimoReais * 100));
  const pontos = BigInt(Math.round(p.paradoPontos * 100));
  return linhas
    .filter((l) => l.dotAtual > BigInt(0))
    .map((l) => {
      const empenhadoBp = (l.empenhado * BigInt(10000)) / l.dotAtual;
      return { ...l, saldo: l.dotAtual - l.empenhado, empenhadoBp, atrasoBp: tempoBp - empenhadoBp };
    })
    .filter((l) => l.atrasoBp >= pontos && l.saldo >= minimo)
    .sort((a, b) => (b.saldo > a.saldo ? 1 : b.saldo < a.saldo ? -1 : a.orgaoCod.localeCompare(b.orgaoCod)));
}
