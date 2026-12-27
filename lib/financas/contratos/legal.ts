// Parâmetros legais com data de vigência e a dedução do regime jurídico do contrato. Funções puras.

export interface LimiteDispensa { de: string; obras: bigint; demais: bigint; pequenasCompras: bigint | null; norma: string; url: string }

// Lei 14.133/2021, art. 75, I (obras, serviços de engenharia e manutenção de veículos) e II (demais).
// Valores lidos nos decretos no site do Planalto em 27/12/2026. O decreto vale até outro o revogar.
// Antes de abril de 2021 valia a Lei 8.666/1993, art. 24, I e II: 10% do limite do convite, atualizado pelo Decreto 9.412/2018.
export const LIMITES_DISPENSA: LimiteDispensa[] = [
  { de: '2018-07-19', obras: 3_300_000n, demais: 1_760_000n, pequenasCompras: null, norma: 'Lei 8.666/1993, art. 24, I e II, e Decreto 9.412/2018', url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/D9412.htm' },
  { de: '2020-03-20', obras: 10_000_000n, demais: 5_000_000n, pequenasCompras: null, norma: 'Lei 14.065/2020, art. 1º, I (durante a calamidade de 2020)', url: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2020/lei/L14065.htm' },
  { de: '2021-01-01', obras: 3_300_000n, demais: 1_760_000n, pequenasCompras: null, norma: 'Lei 8.666/1993, art. 24, I e II, e Decreto 9.412/2018', url: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/decreto/D9412.htm' },
  { de: '2021-04-01', obras: 10_000_000n, demais: 5_000_000n, pequenasCompras: 1_000_000n, norma: 'Lei 14.133/2021, art. 75, I e II (valores originais)', url: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/L14133.htm' },
  { de: '2022-01-01', obras: 10_804_082n, demais: 5_402_041n, pequenasCompras: 1_080_408n, norma: 'Decreto 10.922/2021', url: 'https://www.planalto.gov.br/ccivil_03/_Ato2019-2022/2021/Decreto/D10922.htm' },
  { de: '2023-01-01', obras: 11_441_665n, demais: 5_720_833n, pequenasCompras: 1_144_166n, norma: 'Decreto 11.317/2022', url: 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2022/Decreto/D11317.htm' },
  { de: '2024-01-01', obras: 11_981_202n, demais: 5_990_602n, pequenasCompras: 1_198_120n, norma: 'Decreto 11.871/2023', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/Decreto/D11871.htm' },
  { de: '2025-01-01', obras: 12_545_115n, demais: 6_272_559n, pequenasCompras: 1_254_511n, norma: 'Decreto 12.343/2024', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/decreto/D12343.htm' },
  { de: '2026-01-01', obras: 13_098_420n, demais: 6_549_211n, pequenasCompras: 1_309_841n, norma: 'Decreto 12.807/2025', url: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/Decreto/D12807.htm' },
];
const dia = (d: Date) => d.toISOString().slice(0, 10);

/** O limite que valia na data. null = antes de 19/07/2018 (sem limite cadastrado). De 01/04/2021 a 30/12/2023 as duas leis valiam: usa o limite maior, o da lei nova. `conferir` = a tabela pode não ter o decreto daquele ano. */
export function limiteDispensa(data: Date): (LimiteDispensa & { conferir: boolean }) | null {
  const l = [...LIMITES_DISPENSA].reverse().find((x) => x.de <= dia(data));
  if (!l) return null;
  return { ...l, conferir: data.getUTCFullYear() > Number(LIMITES_DISPENSA.at(-1)!.de.slice(0, 4)) };
}

export type Regime = 'Lei 14.133/2021' | 'Lei 8.666/1993' | 'indefinido';
export interface RegimeDeduzido { regime: Regime; confirmado: boolean; motivo: string }

/**
 * O portal não publica o regime. Pela data de assinatura: antes de 01/04/2021 só existia a lei antiga (art. 190);
 * daí até 30/12/2023 o município podia escolher; depois, o edital antigo (publicado até 29/12/2023) ainda leva o contrato à lei antiga (art. 191).
 */
export function regimeJuridico(c: { assinatura: Date | null; inicio?: Date | null }): RegimeDeduzido {
  const d = c.assinatura ?? c.inicio ?? null;
  if (!d) return { regime: 'indefinido', confirmado: false, motivo: 'contrato sem data de assinatura publicada' };
  if (dia(d) < '2021-04-01') return { regime: 'Lei 8.666/1993', confirmado: true, motivo: 'assinado antes da Lei 14.133/2021 (art. 190)' };
  if (dia(d) <= '2023-12-30') return { regime: 'indefinido', confirmado: false, motivo: 'assinado no período em que as duas leis podiam ser usadas (art. 191): conferir no edital' };
  return { regime: 'Lei 14.133/2021', confirmado: false, motivo: 'assinado depois de 30/12/2023; só seria da lei antiga se o edital tivesse saído até 29/12/2023 com essa opção (art. 191)' };
}

/** Domingo de Páscoa (Meeus). */
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const mes = Math.floor((h + l - 7 * m + 90) / 25), diaP = (h + l - 7 * m + 33 * mes + 19) % 32;
  return Date.UTC(ano, mes - 1, diaP);
}
const FIXOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
const ehUtil = (t: number) => {
  const d = new Date(t), s = d.getUTCDay();
  return s !== 0 && s !== 6 && !FIXOS.has(d.toISOString().slice(5, 10)) && t !== pascoa(d.getUTCFullYear()) - 2 * 86400000;
};
/** Dias úteis depois de `de` até `ate` (art. 183: não conta o primeiro dia). Só feriados nacionais. */
export function diasUteis(de: Date, ate: Date): number {
  const zero = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  let n = 0;
  for (let t = zero(de) + 86400000; t <= zero(ate); t += 86400000) if (ehUtil(t)) n++;
  return n;
}

export const ehContratacaoDireta = (modalidade: string) => /DISPENSA|INEXIG/i.test(modalidade.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
export const ehObra = (c: { categoria: string; tipo: string }) => c.categoria === 'Obras e engenharia' || /OBRAS/i.test(c.tipo);
export const ehDispensa = (modalidade: string) => /DISPENSA/i.test(modalidade);
