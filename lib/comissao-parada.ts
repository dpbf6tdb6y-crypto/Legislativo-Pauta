// Em qual comissão uma proposição está parada agora, lido do fluxo de tramitação
// (o mesmo que a tela de edição da proposição grava em Segov.fluxo).
//
// Regra: a comissão foi marcada no fluxo (done) e ainda não tem Aprovado/Reprovado.
// As comissões 1, 2 e 3 são sequenciais, então a matéria está na primeira delas que
// ainda não deu parecer. Se essa comissão faz parte de um Parecer Conjunto, a matéria
// está em todas as comissões do conjunto ao mesmo tempo. Só conta matéria ainda em
// tramitação e que não avançou para votação, dispensa de parecer ou resultado.
import { chavesDoConjunto, COMISSOES_SEQUENCIAIS } from "./fluxo-conjunto"

type Etapa = { done?: boolean; doneAt?: string; data?: any } | undefined
export type Fluxo = Record<string, Etapa> | null | undefined

export type ComissaoAtual = {
  /** Nome como gravado no fluxo ("CLJ — Comissão de Legislação e Justiça") */
  nome: string
  /** Data em que a matéria foi marcada nessa comissão (ISO), se houver */
  desde: string | null
}

export const STATUS_EM_TRAMITACAO = new Set(["Aguardando", "Em análise"])

// Etapas que só acontecem depois que as comissões terminam
const ETAPAS_POSTERIORES = [
  "dispensaParecer", "votacao1", "votacao2", "resultadoFinal", "sancaoVeto", "vetoManutencao", "promulgacao",
]

function nomeDaComissao(etapa: Etapa, chave: string): string {
  const nome = etapa?.data?.comissaoNome
  if (typeof nome === "string" && nome.trim()) return nome.trim()
  return chave === "comissaoEspecial" ? "Comissão Especial" : "Comissão sem nome"
}

export function comissoesAtuais(item: { status: string; fluxo?: unknown }): ComissaoAtual[] {
  if (!STATUS_EM_TRAMITACAO.has(item.status)) return []
  const fluxo = (item.fluxo && typeof item.fluxo === "object" ? item.fluxo : null) as Fluxo
  if (!fluxo) return []
  if (ETAPAS_POSTERIORES.some(k => fluxo[k]?.done)) return []

  const pendente = (k: string) => !!fluxo[k]?.done && !fluxo[k]?.data?.resultado
  const conjunto = chavesDoConjunto(fluxo)
  const conjuntoDecidido = !!fluxo.comissaoConjunta?.data?.resultado || conjunto.some(k => !!fluxo[k]?.data?.resultado)

  const primeira = COMISSOES_SEQUENCIAIS.find(k => pendente(k) && !(conjunto.includes(k) && conjuntoDecidido))
  if (primeira) {
    const chaves = conjunto.includes(primeira) ? conjunto.filter(pendente) : [primeira]
    return chaves.map(k => ({ nome: nomeDaComissao(fluxo[k], k), desde: fluxo[k]?.doneAt ?? null }))
  }
  if (pendente("comissaoEspecial")) {
    return [{ nome: nomeDaComissao(fluxo.comissaoEspecial, "comissaoEspecial"), desde: fluxo.comissaoEspecial?.doneAt ?? null }]
  }
  return []
}

/** "CLJ — Comissão de Legislação e Justiça" → { sigla: "CLJ", nome: "Comissão de Legislação e Justiça" } */
export function separarSigla(nomeCompleto: string): { sigla: string | null; nome: string } {
  const i = nomeCompleto.indexOf(" — ")
  if (i < 0) return { sigla: null, nome: nomeCompleto }
  return { sigla: nomeCompleto.slice(0, i), nome: nomeCompleto.slice(i + 3) }
}

/** Dias inteiros desde a data (null quando não há data). */
export function diasDesde(iso: string | null, agora: Date = new Date()): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((agora.getTime() - t) / 86_400_000))
}
