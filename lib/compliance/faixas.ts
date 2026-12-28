// Faixas do semáforo e demais parâmetros do Compliance. Funções puras (sem banco).
// Os padrões abaixo valem até o controlador mudar na tela "Parâmetros e prazos".
import type { Nivel, NivelLRF } from '@/lib/financas/painel/fiscal';

/** Código dos apontamentos criados pelo botão "Levar ao controlador" (não vêm de regra). */
export const CODIGO_ENCAMINHADO = 'ENC';

export interface Parametros {
  minimosFolgaPontos: number;
  camaraAtencaoPct: number;
  camaraGravePct: number;
  dividaAlertaPctDoLimite: number;
  creditosToleranciaReais: number;
  paradoPontos: number;
  paradoSaldoMinimoReais: number;
  cobrancaPrazoDias: number;
  contratosDesdeAno: number;
}

export const DEFINICOES_PARAMETROS: { chave: keyof Parametros; padrao: number; rotulo: string; ajuda: string; min: number; max: number }[] = [
  { chave: 'minimosFolgaPontos', padrao: 3, rotulo: 'Educação, Saúde e FUNDEB: folga mínima para "Folgado" (pontos percentuais)', ajuda: 'Entre 0 e este valor aparece "Apertado"; abaixo de 0, "Abaixo do mínimo".', min: 0, max: 50 },
  { chave: 'camaraAtencaoPct', padrao: 85, rotulo: 'Câmara: "Atenção" a partir de (% do teto)', ajuda: 'Percentual do teto do art. 29-A já empenhado.', min: 1, max: 100 },
  { chave: 'camaraGravePct', padrao: 100, rotulo: 'Câmara: "Grave" quando o gasto passa de (% do teto)', ajuda: 'Vale para o empenhado e para a projeção do ano (dotação atualizada da Câmara sobre o teto, estimativa).', min: 50, max: 150 },
  { chave: 'dividaAlertaPctDoLimite', padrao: 90, rotulo: 'Dívida: "Atenção" a partir de (% do limite legal)', ajuda: '90% de um limite de 120% da receita líquida = 108%.', min: 1, max: 100 },
  { chave: 'creditosToleranciaReais', padrao: 0, rotulo: 'Créditos sem cobertura identificada: tolerância (R$)', ajuda: 'Acima deste valor aparece "Explicar".', min: 0, max: 1e12 },
  { chave: 'paradoPontos', padrao: 10, rotulo: 'Dinheiro parado: atraso mínimo (pontos percentuais)', ajuda: 'Parte do ano decorrida menos parte empenhada da dotação.', min: 0, max: 100 },
  { chave: 'paradoSaldoMinimoReais', padrao: 1_000_000, rotulo: 'Dinheiro parado: saldo mínimo (R$)', ajuda: 'Dotação atualizada menos empenhado.', min: 0, max: 1e12 },
  { chave: 'cobrancaPrazoDias', padrao: 7, rotulo: 'Prazo do botão "Pedir explicação" (dias)', ajuda: 'Dias corridos a partir de hoje.', min: 1, max: 90 },
  { chave: 'contratosDesdeAno', padrao: 2021, rotulo: 'Inteligência de contratos: analisar a partir do ano', ajuda: 'Contratos mais antigos só entram se ainda estiverem vigentes. Ao recuar o ano, a rotina da madrugada passa a ler também os empenhos dele. Nada é apagado.', min: 2000, max: 2100 },
];

export const PARAMETROS_PADRAO = Object.fromEntries(DEFINICOES_PARAMETROS.map((d) => [d.chave, d.padrao])) as unknown as Parametros;

/** Valores gravados no banco por cima dos padrões; o que não for número dentro da faixa é ignorado. */
export function montarParametros(gravados: { chave: string; valor: string }[]): Parametros {
  const p = { ...PARAMETROS_PADRAO };
  for (const d of DEFINICOES_PARAMETROS) {
    const g = gravados.find((x) => x.chave === d.chave);
    if (!g || g.valor.trim() === '') continue;
    const n = Number(g.valor);
    if (Number.isFinite(n) && n >= d.min && n <= d.max) p[d.chave] = n;
  }
  return p;
}

// ---------------------------------------------------------------- semáforo

export type Sinal = 'grave' | 'atencao' | 'folgado' | 'sem_dado';
export interface Estado { sinal: Sinal; texto: string }

export const FORMA: Record<Sinal, string> = { grave: '■', atencao: '▲', folgado: '●', sem_dado: '○' };
export const PESO_SINAL: Record<Sinal, number> = { grave: 0, atencao: 1, folgado: 2, sem_dado: 3 };
/** o mesmo sinal nas cores dos medidores do Painel */
export const nivelDoSinal = (s: Sinal): Nivel => (s === 'grave' ? 'atencao' : s === 'atencao' ? 'observacao' : 'ok');

const estado = (sinal: Sinal, texto: string): Estado => ({ sinal, texto });
const bp = (pontos: number) => BigInt(Math.round(pontos * 100));

export function estadoMinimo(pctBp: bigint, minimoBp: bigint, p: Parametros): Estado {
  const folga = pctBp - minimoBp;
  if (folga < BigInt(0)) return estado('grave', 'Abaixo do mínimo');
  return folga >= bp(p.minimosFolgaPontos) ? estado('folgado', 'Folgado') : estado('atencao', 'Apertado');
}

export function estadoPessoal(nivel: NivelLRF): Estado {
  if (nivel === 'abaixo') return estado('folgado', 'Folgado');
  return nivel === 'alerta' ? estado('atencao', 'Atenção') : estado('grave', 'Grave');
}

/** `pct` = empenhado ÷ teto hoje; `projecaoPct` = gasto previsto do ano ÷ teto (null quando não há dotação). */
export function estadoCamara(pct: number, projecaoPct: number | null, p: Parametros): Estado {
  if (pct > p.camaraGravePct || (projecaoPct !== null && projecaoPct > p.camaraGravePct)) return estado('grave', 'Grave');
  return pct >= p.camaraAtencaoPct ? estado('atencao', 'Atenção') : estado('folgado', 'Folgado');
}

export function estadoDivida(pctBp: bigint, limiteBp: bigint, p: Parametros): Estado {
  if (pctBp > limiteBp) return estado('grave', 'Grave');
  return pctBp * BigInt(10000) >= limiteBp * bp(p.dividaAlertaPctDoLimite) ? estado('atencao', 'Atenção') : estado('folgado', 'Folgado');
}

export function estadoPrimario(meta: bigint, apurado: bigint): Estado {
  return apurado < meta ? estado('grave', 'Fora da meta') : estado('folgado', 'Folgado');
}

export function estadoCreditos(semExplicacao: bigint, p: Parametros): Estado {
  return semExplicacao > BigInt(Math.round(p.creditosToleranciaReais * 100)) ? estado('grave', 'Explicar') : estado('folgado', 'Folgado');
}

/** Os números que a comprovação de caixa cobre: se receita ou pago mudarem, ela deixa de valer. */
export const assinaturaCaixa = (x: { ano: number; receita: bigint; pago: bigint }) => `${x.ano}:${x.receita}:${x.pago}`;
