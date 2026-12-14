import { describe, it, expect } from "vitest"
import { somarMeses, prazoInicial, renovar, classificar } from "./acompanhamento-prazo"

const D = (s: string) => new Date(`${s}T12:00:00Z`)
const dia = (d: Date) => d.toISOString().slice(0, 10)

describe("somar meses", () => {
  it("soma 12 meses e respeita fim de mês", () => {
    expect(dia(prazoInicial(D("2026-12-14")))).toBe("2027-12-14")
    expect(dia(somarMeses(D("2026-08-31"), 6))).toBe("2027-02-28")
    expect(dia(somarMeses(D("2028-02-29"), 12))).toBe("2029-02-28")
  })
})

describe("renovar", () => {
  it("soma 12 meses ao vencimento quando ainda não venceu", () => {
    expect(dia(renovar(D("2027-01-10"), D("2026-12-14")))).toBe("2028-01-10")
  })
  it("conta a partir de hoje quando já venceu", () => {
    expect(dia(renovar(D("2026-01-10"), D("2026-12-14")))).toBe("2027-12-14")
  })
})

describe("classificar", () => {
  const agora = D("2026-12-14")
  const lista = [
    { id: "venceu", venceEm: D("2026-12-01"), avisadoEm: null },
    { id: "em-10-dias", venceEm: D("2026-12-24"), avisadoEm: null },
    { id: "em-30-dias", venceEm: D("2027-01-13"), avisadoEm: null },
    { id: "ja-avisado", venceEm: D("2026-12-20"), avisadoEm: D("2026-12-01") },
    { id: "longe", venceEm: D("2027-06-01"), avisadoEm: null },
  ]
  it("apaga só os vencidos e avisa os que vencem em até 30 dias sem aviso anterior", () => {
    const r = classificar(lista, agora)
    expect(r.vencidos.map(p => p.id)).toEqual(["venceu"])
    expect(r.aAvisar.map(p => p.id)).toEqual(["em-10-dias", "em-30-dias"])
  })
})
