import { describe, it, expect } from "vitest"
import { proximoNumeroProtocolo, rotuloProtocolo } from "./protocolo"

describe("protocolo", () => {
  it("começa em 1 no ano sem protocolos", () => expect(proximoNumeroProtocolo([])).toBe(1))
  it("segue o maior número do ano, mesmo com buracos", () => expect(proximoNumeroProtocolo([1, 2, 7])).toBe(8))
  it("mostra com quatro dígitos e o ano", () => expect(rotuloProtocolo({ numero: 12, ano: 2026 })).toBe("0012/2026"))
})
