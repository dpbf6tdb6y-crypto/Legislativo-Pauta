import { describe, it, expect } from "vitest"
import { tipoNormaDaProposicao, proximoNumero, rotuloNorma, tiposNormaDisponiveis, TIPOS_NORMA } from "./norma-juridica"

describe("tipo da norma", () => {
  it("projeto de lei vira lei ordinária e os demais seguem o tipo", () => {
    expect(tipoNormaDaProposicao("PL")).toBe("Lei Ordinária")
    expect(tipoNormaDaProposicao("Projeto de Lei Complementar")).toBe("Lei Complementar")
    expect(tipoNormaDaProposicao("PDL")).toBe("Decreto Legislativo")
    expect(tipoNormaDaProposicao("Projeto de Resolução")).toBe("Resolução")
    expect(tipoNormaDaProposicao("PELO")).toBe("Emenda à Lei Orgânica")
  })
  it("requerimento, moção e desconhecido não geram norma", () => {
    expect(tipoNormaDaProposicao("REQ")).toBeNull()
    expect(tipoNormaDaProposicao("Moção")).toBeNull()
    expect(tipoNormaDaProposicao(null)).toBeNull()
  })
})

describe("próximo número", () => {
  const n = [
    { tipo: "Lei Ordinária", ano: 2026, numero: 41 }, { tipo: "Lei Ordinária", ano: 2026, numero: 7 },
    { tipo: "Lei Ordinária", ano: 2025, numero: 90 }, { tipo: "Resolução", ano: 2026, numero: 3 },
  ]
  it("usa o maior do mesmo tipo e ano mais um", () => {
    expect(proximoNumero(n, "Lei Ordinária", 2026)).toBe(42)
    expect(proximoNumero(n, "Resolução", 2026)).toBe(4)
  })
  it("começa em 1 quando não há nenhum", () => {
    expect(proximoNumero(n, "Decreto Legislativo", 2026)).toBe(1)
    expect(rotuloNorma({ tipo: "Lei Ordinária", numero: 42, ano: 2026 })).toBe("Lei Ordinária nº 42/2026")
  })
})

describe("tiposNormaDisponiveis", () => {
  it("sem extras devolve só os fixos", () => {
    expect(tiposNormaDisponiveis([])).toEqual([...TIPOS_NORMA])
  })
  it("acrescenta os cadastrados sem repetir", () => {
    const r = tiposNormaDisponiveis(["Portaria", "lei ordinária", " Portaria "])
    expect(r).toContain("Portaria")
    expect(r.filter(t => t.toLowerCase() === "lei ordinária")).toHaveLength(1)
    expect(r.filter(t => t === "Portaria")).toHaveLength(1)
  })
})
