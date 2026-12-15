// Ações em lote sobre proposições selecionadas na lista.
import { validarAnexada } from "./segov-anexos"

export const STATUS_VALIDOS = ["Aguardando", "Em análise", "Aprovado", "Sancionado", "Promulgado", "Rejeitado", "Arquivado", "Retirado"] as const
export const MAX_LOTE = 200

/**
 * Decide quais matérias podem ser anexadas à principal. Cada uma é conferida com as mesmas regras da tela individual,
 * já contando as anexações aceitas antes dela no mesmo lote. As recusadas voltam com o motivo.
 */
export function planejarAnexacoes(principalId: string, ids: string[], paresExistentes: { segovId: string; anexadaId: string }[]) {
  const pares = [...paresExistentes]
  const aceitas: string[] = []
  const recusadas: { id: string; motivo: string }[] = []
  for (const id of Array.from(new Set(ids))) {
    const motivo = validarAnexada(principalId, id, pares)
    if (motivo) recusadas.push({ id, motivo })
    else { aceitas.push(id); pares.push({ segovId: principalId, anexadaId: id }) }
  }
  return { aceitas, recusadas }
}
