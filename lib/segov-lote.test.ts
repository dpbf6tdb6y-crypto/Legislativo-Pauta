import { describe, it, expect } from "vitest"
import { planejarAnexacoes } from "./segov-lote"

describe("planejarAnexacoes", () => {
  it("aceita as matérias livres e recusa a própria principal", () => {
    const r = planejarAnexacoes("P", ["A", "B", "P"], [])
    expect(r.aceitas).toEqual(["A", "B"])
    expect(r.recusadas).toEqual([{ id: "P", motivo: expect.stringMatching(/ela mesma/) }])
  })
  it("recusa a que já é anexada de outra matéria", () => {
    const r = planejarAnexacoes("P", ["A", "B"], [{ segovId: "X", anexadaId: "A" }])
    expect(r.aceitas).toEqual(["B"])
    expect(r.recusadas[0].id).toBe("A")
  })
  it("não repete a mesma matéria duas vezes no lote", () => {
    const r = planejarAnexacoes("P", ["A", "A"], [])
    expect(r.aceitas).toEqual(["A"])
  })
  it("recusa quando a principal já é anexada de outra", () => {
    const r = planejarAnexacoes("P", ["A"], [{ segovId: "X", anexadaId: "P" }])
    expect(r.aceitas).toEqual([])
    expect(r.recusadas).toHaveLength(1)
  })
})
