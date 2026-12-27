// Comparações entre fontes e leitura do alcance de uma sanção. Funções puras.
import { brl } from '@/lib/financas/dinheiro';
import { normalizar } from './texto';

const dia = (d: Date | null) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : '');

/** O mesmo contrato no portal e no PNCP: só compara o que as duas fontes informam. */
export function divergenciasPncp(
  c: { valorInicial: bigint; assinatura: Date | null; inicio: Date | null; fim: Date | null },
  p: { valorInicial: bigint; assinatura: Date | null; inicio: Date | null; fim: Date | null },
  termos: { mudaVigencia: boolean }[] = [],
) {
  const out: { campo: string; portal: string; pncp: string }[] = [];
  if (c.valorInicial > 0n && p.valorInicial > 0n && c.valorInicial !== p.valorInicial) out.push({ campo: 'valor inicial', portal: brl(c.valorInicial), pncp: brl(p.valorInicial) });
  const datas: [string, Date | null, Date | null][] = [['assinatura', c.assinatura, p.assinatura], ['início da vigência', c.inicio, p.inicio]];
  // com aditivo de prazo, o portal mostra o fim prorrogado e o PNCP o original
  if (!termos.some((t) => t.mudaVigencia)) datas.push(['fim da vigência', c.fim, p.fim]);
  for (const [campo, a, b] of datas) if (a && b && dia(a) !== dia(b)) out.push({ campo, portal: dia(a), pncp: dia(b) });
  return out;
}

export interface Sancao { categoria: string; inicio: Date | null; fim: Date | null; orgao: string; uf: string; esfera: string; abrangencia: string; fundamento?: string }

export const sancaoVigente = (s: { inicio: Date | null; fim: Date | null }, em: Date) => (!s.inicio || s.inicio <= em) && (!s.fim || s.fim >= em);

/**
 * A sanção pode alcançar Nova Lima? "sim": vale para todos os entes ou foi aplicada pelo próprio município;
 * "nao": impedimento restrito a outro ente, ou punição que não impede contratar; "conferir": o cadastro não deixa claro.
 */
export function alcancaMunicipio(s: Sancao, municipio = 'NOVA LIMA'): 'sim' | 'nao' | 'conferir' {
  const cat = normalizar(s.categoria), abr = normalizar(s.abrangencia), org = normalizar(s.orgao);
  if (/^(MULTA|PUBLICACAO)/.test(cat)) return 'nao';
  if (/INIDONE/.test(cat) || /TODAS AS ESFERAS/.test(abr)) return 'sim';
  if (org.includes(municipio) && (!s.uf || s.uf === 'MG')) return 'sim';
  // proibição que vem de condenação judicial (improbidade) costuma valer para todo o poder público
  if (/8 ?429|IMPROBIDADE/.test(normalizar(s.fundamento ?? ''))) return 'conferir';
  // art. 156, § 4º: o impedimento vale para o ente que puniu
  if (/IMPEDIMENTO/.test(cat)) return org || s.esfera ? 'nao' : 'conferir';
  // suspensão da lei antiga por outro município: o alcance é discutido
  if (/TODOS OS PODERES/.test(abr) && normalizar(s.esfera).includes('MUNICIPAL')) return 'conferir';
  if (/ESFERA|NO ORGAO|ORGAO SANCIONADOR|NOS LIMITES/.test(abr)) return 'nao';
  return 'conferir';
}

export const CNPJ_MUNICIPIO: Record<string, string> = { 'nova-lima': '22934889000117' }; // conferido na Receita (BrasilAPI) em 27/12/2026
