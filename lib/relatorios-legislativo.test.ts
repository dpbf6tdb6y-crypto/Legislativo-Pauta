import { describe, it, expect } from "vitest"
import { contarPor, presencaPorVereador, votosPorVereador, acharInconsistencias } from "./relatorios-legislativo"

const nomes = new Map([["a", "Ana"], ["b", "Beto"]])

describe("contarPor", () => {
  it("conta e ordena do maior para o menor", () => {
    expect(contarPor(["x", "y", "x", ""], s => s)).toEqual([{ grupo: "x", total: 2 }, { grupo: "(sem valor)", total: 1 }, { grupo: "y", total: 1 }])
  })
})
describe("presencaPorVereador", () => {
  it("calcula o comparecimento", () => {
    const r = presencaPorVereador([{ vereadorId: "a", status: "presente" }, { vereadorId: "a", status: "ausente" }, { vereadorId: "b", status: "justificado" }], nomes)
    expect(r[0]).toMatchObject({ Vereador: "Ana", Presente: 1, Ausente: 1, "Comparecimento %": 50 })
    expect(r[1]).toMatchObject({ Vereador: "Beto", Justificado: 1, "Comparecimento %": 0 })
  })
})
describe("votosPorVereador", () => {
  it("separa sim, não, abstenção e outros", () => {
    const r = votosPorVereador([{ vereadorId: "a", voto: "sim" }, { vereadorId: "a", voto: "nao" }, { vereadorId: "a", voto: "ausente" }], nomes)
    expect(r[0]).toMatchObject({ Sim: 1, "Não": 1, "Abstenção": 0, Outros: 1 })
  })
})
describe("acharInconsistencias", () => {
  const base = { id: "1", tipo: "PL", numero: "10", ano: 2026, ementa: "Texto", status: "Aguardando", temAutor: true, temNorma: false }
  it("não aponta uma proposição em ordem", () => {
    expect(acharInconsistencias({ segovs: [base], sessoes: [] })).toEqual([])
  })
  it("aponta sem autor, sem ementa e número repetido", () => {
    const r = acharInconsistencias({ segovs: [{ ...base, temAutor: false, ementa: " " }, { ...base, id: "2" }], sessoes: [] }).map(i => i.regra)
    expect(r).toEqual(expect.arrayContaining(["Sem autor", "Sem ementa", "Número repetido"]))
  })
  it("aponta sancionada sem norma só quando o tipo gera norma", () => {
    expect(acharInconsistencias({ segovs: [{ ...base, status: "Sancionado" }], sessoes: [] }).map(i => i.regra)).toContain("Sancionada sem norma")
    expect(acharInconsistencias({ segovs: [{ ...base, tipo: "Requerimento", status: "Sancionado" }], sessoes: [] }).map(i => i.regra)).not.toContain("Sancionada sem norma")
    expect(acharInconsistencias({ segovs: [{ ...base, status: "Sancionado", temNorma: true }], sessoes: [] })).toEqual([])
  })
  it("aponta sessão fechada com itens sem resultado", () => {
    expect(acharInconsistencias({ segovs: [], sessoes: [{ id: "s", data: "01/12/2026", tipo: "Ordinária", semResultado: 2 }] })[0].link).toBe("/dashboard/sessoes/s")
  })
})
