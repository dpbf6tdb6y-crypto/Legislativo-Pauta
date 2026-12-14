// Pauta da sessão para itens do cadastro de proposições (Segov) e de requerimentos.
// Ao fechar a sessão, o resultado de cada item é gravado no fluxo do próprio cadastro.

export type OrigemPauta = "segov" | "requerimento"
export type ResultadoPauta = "aprovado" | "reprovado" | "adiado" | "retirado"
export const RESULTADOS_PAUTA: ResultadoPauta[] = ["aprovado", "reprovado", "adiado", "retirado"]

export type Etapa = { done?: boolean; doneAt?: string; data?: { resultado?: string } | null }
export type Fluxo = Record<string, Etapa | undefined | null>

const PAUTADO = ["pautado", "pautado2", "pautado3", "pautado4", "pautado5"]
const RETIRADO = ["retiradoPauta", "retiradoPauta2", "retiradoPauta3", "retiradoPauta4", "retiradoPauta5"]
const VOTACAO = ["votacao1", "votacao2"]

function proximaLivre(fluxo: Fluxo, chaves: string[]): string | null {
  return chaves.find(k => !fluxo[k]?.done) ?? null
}

/** Devolve o fluxo (e o status, quando muda) depois de a sessão fechar com o resultado do item. */
export function aplicarResultado(
  origem: OrigemPauta,
  fluxoAtual: Fluxo | null | undefined,
  resultado: ResultadoPauta,
  quando: string,
): { fluxo: Fluxo; status?: string } {
  const fluxo: Fluxo = { ...(fluxoAtual ?? {}) }
  const marca = (k: string | null, data?: Etapa["data"]) => {
    if (k) fluxo[k] = { done: true, doneAt: quando, ...(data ? { data } : {}) }
  }

  if (origem === "requerimento") {
    marca("pautado")
    if (resultado === "retirado") return { fluxo, status: "Retirado" }
    if (resultado === "adiado") return { fluxo }
    marca("leituraVotacao")
    marca("resultado", { resultado })
    return { fluxo, status: resultado === "aprovado" ? "Aprovado" : "Rejeitado" }
  }

  // segov: cada ida à pauta ocupa a próxima casa livre
  if (resultado === "retirado") {
    marca(proximaLivre(fluxo, PAUTADO))
    marca(proximaLivre(fluxo, RETIRADO))
    return { fluxo }
  }
  marca(proximaLivre(fluxo, PAUTADO))
  if (resultado === "aprovado" || resultado === "reprovado") {
    marca(proximaLivre(fluxo, VOTACAO), { resultado })
  }
  return { fluxo }
}
