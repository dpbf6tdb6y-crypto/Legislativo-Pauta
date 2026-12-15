// Norma gerada a partir de uma proposição aprovada.
import { siglaDoTipo } from "./pauta-camara"

export const TIPOS_NORMA = ["Lei Ordinária", "Lei Complementar", "Decreto Legislativo", "Resolução", "Emenda à Lei Orgânica"] as const
export type TipoNorma = (typeof TIPOS_NORMA)[number]

const POR_SIGLA: Record<string, TipoNorma> = {
  PL: "Lei Ordinária",
  PLC: "Lei Complementar",
  PDL: "Decreto Legislativo",
  RES: "Resolução",
  PELO: "Emenda à Lei Orgânica",
}

/** Tipo de norma que costuma sair de cada tipo de proposição; null para requerimento, moção e indicação. */
export function tipoNormaDaProposicao(tipoProposicao: string | null | undefined): TipoNorma | null {
  const sigla = siglaDoTipo(tipoProposicao)
  return (sigla && POR_SIGLA[sigla]) || null
}

/** Sugestão de número: o maior já usado no ano para o tipo, mais um. A equipe confere e pode trocar. */
export function proximoNumero(existentes: { tipo: string; ano: number; numero: number }[], tipo: string, ano: number): number {
  const usados = existentes.filter(n => n.tipo === tipo && n.ano === ano).map(n => n.numero)
  return (usados.length ? Math.max(...usados) : 0) + 1
}

export const rotuloNorma = (n: { tipo: string; numero: number; ano: number }) => `${n.tipo} nº ${n.numero}/${n.ano}`

/** Tipos fixos mais os cadastrados em Configurações (sem repetir, ignorando maiúsculas). */
export function tiposNormaDisponiveis(extras: string[]): string[] {
  const vistos = new Set<string>()
  const lista: string[] = []
  for (const t of [...TIPOS_NORMA, ...extras.map(e => e.trim()).filter(Boolean)]) {
    const k = t.toLowerCase()
    if (!vistos.has(k)) { vistos.add(k); lista.push(t) }
  }
  return lista
}
