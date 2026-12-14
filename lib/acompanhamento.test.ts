import { describe, it, expect, vi } from "vitest"
vi.mock("@/lib/prisma", () => ({ prisma: {} }))
vi.mock("@/lib/gmail", () => ({ enviarEmail: vi.fn() }))
import { emailValido, montarAviso } from "./acompanhamento"

describe("e-mail", () => {
  it("aceita endereço comum e recusa o que não é e-mail", () => {
    expect(emailValido("maria@exemplo.com.br")).toBe(true)
    expect(emailValido("sem-arroba")).toBe(false)
    expect(emailValido("a b@c.com")).toBe(false)
  })
})

describe("aviso", () => {
  const base = { tipo: "PL", numero: "12", ano: 2026, ementa: "Dispõe sobre <b>algo</b> & mais", statusAnterior: "Aguardando", statusNovo: "Aprovado", linkSair: "https://x.test/sair?token=abc" }
  it("assunto traz a proposição e a nova situação", () => {
    expect(montarAviso(base).subject).toBe("PL 12/2026: situação mudou para Aprovado")
  })
  it("escapa HTML do texto da proposição", () => {
    const { html } = montarAviso(base)
    expect(html).not.toContain("<b>algo</b>")
    expect(html).toContain("&lt;b&gt;algo&lt;/b&gt; &amp; mais")
    expect(html).toContain("https://x.test/sair?token=abc")
  })
})
