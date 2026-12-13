import { describe, it, expect } from "vitest"
import { comissoesAtuais, diasDesde, separarSigla } from "./comissao-parada"

const CLJ = "CLJ — Comissão de Legislação e Justiça"
const CFO = "CFO — Comissão de Finanças e Orçamento"
const marcada = (nome: string, doneAt = "2026-11-01T12:00:00.000Z", resultado?: string) =>
  ({ done: true, doneAt, data: { comissaoNome: nome, ...(resultado ? { resultado } : {}) } })

describe("comissoesAtuais", () => {
  it("matéria na primeira comissão sem parecer", () => {
    const r = comissoesAtuais({ status: "Em análise", fluxo: { comissao1: marcada(CLJ), comissao2: marcada(CFO) } })
    expect(r).toEqual([{ nome: CLJ, desde: "2026-11-01T12:00:00.000Z" }])
  })
  it("passa para a próxima quando a anterior deu parecer", () => {
    const r = comissoesAtuais({ status: "Em análise", fluxo: { comissao1: marcada(CLJ, undefined, "aprovado"), comissao2: marcada(CFO) } })
    expect(r.map(c => c.nome)).toEqual([CFO])
  })
  it("parecer conjunto: está em todas as comissões do conjunto", () => {
    const fluxo = { comissao1: marcada(CLJ), comissao2: marcada(CFO), comissaoConjunta: { done: true, data: {} } }
    expect(comissoesAtuais({ status: "Aguardando", fluxo }).map(c => c.nome)).toEqual([CLJ, CFO])
  })
  it("parecer conjunto já decidido não conta", () => {
    const fluxo = { comissao1: marcada(CLJ), comissao2: marcada(CFO), comissaoConjunta: { done: true, data: { resultado: "aprovado" } } }
    expect(comissoesAtuais({ status: "Em análise", fluxo })).toEqual([])
  })
  it("não conta matéria encerrada, votada ou sem fluxo", () => {
    expect(comissoesAtuais({ status: "Aprovado", fluxo: { comissao1: marcada(CLJ) } })).toEqual([])
    expect(comissoesAtuais({ status: "Em análise", fluxo: { comissao1: marcada(CLJ), votacao1: { done: true } } })).toEqual([])
    expect(comissoesAtuais({ status: "Em análise", fluxo: null })).toEqual([])
  })
  it("comissão especial pendente", () => {
    const r = comissoesAtuais({ status: "Em análise", fluxo: { comissaoEspecial: { done: true, doneAt: "2026-10-01T12:00:00.000Z", data: { nome1: "Fulano" } } } })
    expect(r).toEqual([{ nome: "Comissão Especial", desde: "2026-10-01T12:00:00.000Z" }])
  })
})

describe("auxiliares", () => {
  it("separa a sigla", () => {
    expect(separarSigla(CLJ)).toEqual({ sigla: "CLJ", nome: "Comissão de Legislação e Justiça" })
    expect(separarSigla("Comissão Especial")).toEqual({ sigla: null, nome: "Comissão Especial" })
  })
  it("conta dias", () => {
    expect(diasDesde("2026-12-01T12:00:00.000Z", new Date("2026-12-13T13:00:00.000Z"))).toBe(12)
    expect(diasDesde(null)).toBeNull()
  })
})
