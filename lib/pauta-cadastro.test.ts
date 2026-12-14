import { describe, it, expect } from "vitest"
import { aplicarResultado } from "./pauta-cadastro"

const Q = "2026-12-15T00:00:00.000Z"

describe("requerimento", () => {
  it("aprovado marca pautado, leitura/votação e resultado", () => {
    const r = aplicarResultado("requerimento", { protocolado: { done: true } }, "aprovado", Q)
    expect(r.status).toBe("Aprovado")
    expect(r.fluxo.pautado?.done).toBe(true)
    expect(r.fluxo.resultado?.data?.resultado).toBe("aprovado")
    expect(r.fluxo.protocolado?.done).toBe(true)
  })
  it("reprovado vira Rejeitado, retirado vira Retirado, adiado não muda status", () => {
    expect(aplicarResultado("requerimento", null, "reprovado", Q).status).toBe("Rejeitado")
    expect(aplicarResultado("requerimento", null, "retirado", Q).status).toBe("Retirado")
    const a = aplicarResultado("requerimento", null, "adiado", Q)
    expect(a.status).toBeUndefined()
    expect(a.fluxo.resultado).toBeUndefined()
  })
})

describe("segov", () => {
  it("usa a próxima casa livre de pautado e de retirada", () => {
    const f1 = aplicarResultado("segov", null, "retirado", Q).fluxo
    expect(f1.pautado?.done && f1.retiradoPauta?.done).toBe(true)
    const f2 = aplicarResultado("segov", f1, "retirado", Q).fluxo
    expect(f2.pautado2?.done && f2.retiradoPauta2?.done).toBe(true)
  })
  it("votação aprovada vai para votacao1 e depois votacao2", () => {
    const f1 = aplicarResultado("segov", null, "aprovado", Q).fluxo
    expect(f1.votacao1?.data?.resultado).toBe("aprovado")
    const f2 = aplicarResultado("segov", f1, "reprovado", Q).fluxo
    expect(f2.votacao2?.data?.resultado).toBe("reprovado")
  })
  it("adiado só registra a ida à pauta", () => {
    const f = aplicarResultado("segov", null, "adiado", Q).fluxo
    expect(f.pautado?.done).toBe(true)
    expect(f.votacao1).toBeUndefined()
  })
})
