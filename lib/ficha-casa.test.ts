import { describe, it, expect } from "vitest"
import { limparFicha } from "./ficha-casa"

describe("limparFicha", () => {
  it("mantém só os campos conhecidos e apara o texto", () => {
    const r = limparFicha({ nome: "  Câmara  ", intruso: "x" })
    expect(r.nome).toBe("Câmara")
    expect(r.endereco).toBe("")
    expect("intruso" in r).toBe(false)
  })
  it("limita o tamanho", () => {
    expect(limparFicha({ nome: "a".repeat(500) }).nome).toHaveLength(300)
  })
})
