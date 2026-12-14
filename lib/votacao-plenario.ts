// Contagem de votos nominais em plenário. Só maioria simples: quórum especial
// (maioria absoluta, dois terços) depende da matéria e do Regimento e não é calculado aqui.

export type Voto = "sim" | "nao" | "abstencao"
export const VOTOS: Voto[] = ["sim", "nao", "abstencao"]
export type Placar = { sim: number; nao: number; abstencao: number; total: number }

export function placar(votos: { voto: string }[]): Placar {
  const p: Placar = { sim: 0, nao: 0, abstencao: 0, total: 0 }
  for (const v of votos) {
    if (v.voto === "sim") p.sim++
    else if (v.voto === "nao") p.nao++
    else if (v.voto === "abstencao") p.abstencao++
    else continue
    p.total++
  }
  return p
}

export function resultadoMaioriaSimples(p: Placar): "aprovado" | "reprovado" | "empate" | "sem_votos" {
  if (p.sim + p.nao === 0) return "sem_votos"
  if (p.sim > p.nao) return "aprovado"
  if (p.nao > p.sim) return "reprovado"
  return "empate"
}

/** Só vereador presente pode votar. Sem registro de presença na sessão, a regra não se aplica. */
export function podeVotar(statusPresenca: string | undefined, haPresencaRegistrada: boolean): boolean {
  if (!haPresencaRegistrada) return true
  return statusPresenca === "presente"
}
