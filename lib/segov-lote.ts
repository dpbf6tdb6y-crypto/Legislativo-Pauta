// Ações em lote sobre proposições selecionadas na lista.
import { validarAnexada } from "./segov-anexos"

// As constantes ficam em segov-lote-constantes.ts (a tela de navegador usa e não pode puxar este arquivo: ele depende de "fs").
export { STATUS_VALIDOS, MAX_LOTE } from "./segov-lote-constantes"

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
