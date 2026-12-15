// Relatórios do legislativo e conferência de inconsistências. Funções puras: os dados chegam já lidos do banco.
import { tipoNormaDaProposicao } from "./norma-juridica"

export type Linha = Record<string, string | number>

export function contarPor<T>(itens: T[], chave: (i: T) => string): { grupo: string; total: number }[] {
  const m = new Map<string, number>()
  for (const i of itens) { const k = chave(i) || "(sem valor)"; m.set(k, (m.get(k) ?? 0) + 1) }
  return Array.from(m, ([grupo, total]) => ({ grupo, total })).sort((a, b) => b.total - a.total || a.grupo.localeCompare(b.grupo, "pt-BR"))
}

/** Presenças por vereador: presente, ausente e justificado, mais o percentual de comparecimento sobre as sessões registradas. */
export function presencaPorVereador(registros: { vereadorId: string; status: string }[], nomes: Map<string, string>): Linha[] {
  const m = new Map<string, { presente: number; ausente: number; justificado: number }>()
  for (const r of registros) {
    const c = m.get(r.vereadorId) ?? { presente: 0, ausente: 0, justificado: 0 }
    if (r.status === "presente") c.presente++
    else if (r.status === "justificado") c.justificado++
    else c.ausente++
    m.set(r.vereadorId, c)
  }
  return Array.from(m, ([id, c]) => {
    const total = c.presente + c.ausente + c.justificado
    return { Vereador: nomes.get(id) ?? id, Presente: c.presente, Ausente: c.ausente, Justificado: c.justificado, "Comparecimento %": total ? Math.round((c.presente / total) * 100) : 0 }
  }).sort((a, b) => String(a.Vereador).localeCompare(String(b.Vereador), "pt-BR"))
}

/** Votos nominais por vereador: quantos sim, não, abstenção e outros. */
export function votosPorVereador(votos: { vereadorId: string; voto: string }[], nomes: Map<string, string>): Linha[] {
  const m = new Map<string, Record<string, number>>()
  for (const v of votos) {
    const c = m.get(v.vereadorId) ?? { sim: 0, nao: 0, abstencao: 0, outros: 0 }
    const k = v.voto === "sim" || v.voto === "nao" || v.voto === "abstencao" ? v.voto : "outros"
    c[k]++
    m.set(v.vereadorId, c)
  }
  return Array.from(m, ([id, c]) => ({ Vereador: nomes.get(id) ?? id, Sim: c.sim, "Não": c.nao, "Abstenção": c.abstencao, Outros: c.outros }))
    .sort((a, b) => String(a.Vereador).localeCompare(String(b.Vereador), "pt-BR"))
}

export type EntradaInconsistencia = {
  segovs: { id: string; tipo: string; numero: string; ano: number; ementa: string; status: string; temAutor: boolean; temNorma: boolean }[]
  sessoes: { id: string; data: string; tipo: string; semResultado: number }[]
}
export type Inconsistencia = { regra: string; descricao: string; link: string }

const rot = (s: { tipo: string; numero: string; ano: number }) => `${s.tipo} ${s.numero}/${s.ano}`

export function acharInconsistencias(e: EntradaInconsistencia): Inconsistencia[] {
  const r: Inconsistencia[] = []
  const vistos = new Map<string, number>()
  for (const s of e.segovs) {
    const k = `${s.tipo}|${s.numero}|${s.ano}`.toLowerCase()
    vistos.set(k, (vistos.get(k) ?? 0) + 1)
  }
  for (const s of e.segovs) {
    const link = `/dashboard/segov/${s.id}/editar`
    if (!s.temAutor) r.push({ regra: "Sem autor", descricao: `${rot(s)} não tem autor cadastrado`, link })
    if (!s.ementa.trim()) r.push({ regra: "Sem ementa", descricao: `${rot(s)} está sem ementa`, link })
    if ((vistos.get(`${s.tipo}|${s.numero}|${s.ano}`.toLowerCase()) ?? 0) > 1) r.push({ regra: "Número repetido", descricao: `${rot(s)} aparece mais de uma vez`, link })
    if ((s.status === "Sancionado" || s.status === "Promulgado") && !s.temNorma && tipoNormaDaProposicao(s.tipo)) {
      r.push({ regra: "Sancionada sem norma", descricao: `${rot(s)} está ${s.status.toLowerCase()} mas não tem norma gerada`, link })
    }
  }
  for (const s of e.sessoes) {
    if (s.semResultado > 0) r.push({ regra: "Sessão fechada com itens sem resultado", descricao: `Sessão ${s.tipo} de ${s.data}: ${s.semResultado} item(ns) sem resultado`, link: `/dashboard/sessoes/${s.id}` })
  }
  return r
}
