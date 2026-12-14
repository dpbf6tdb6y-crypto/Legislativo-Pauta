import { describe, it, expect } from "vitest"
import { placar, resultadoMaioriaSimples, podeVotar } from "./votacao-plenario"

describe("placar", () => {
  it("conta sim, não e abstenção e ignora valores desconhecidos", () => {
    const p = placar([{ voto: "sim" }, { voto: "sim" }, { voto: "nao" }, { voto: "abstencao" }, { voto: "talvez" }])
    expect(p).toEqual({ sim: 2, nao: 1, abstencao: 1, total: 4 })
  })
})

describe("resultado por maioria simples", () => {
  it("aprova, reprova, empata e trata ausência de votos", () => {
    expect(resultadoMaioriaSimples({ sim: 5, nao: 3, abstencao: 1, total: 9 })).toBe("aprovado")
    expect(resultadoMaioriaSimples({ sim: 2, nao: 6, abstencao: 0, total: 8 })).toBe("reprovado")
    expect(resultadoMaioriaSimples({ sim: 4, nao: 4, abstencao: 1, total: 9 })).toBe("empate")
    expect(resultadoMaioriaSimples({ sim: 0, nao: 0, abstencao: 3, total: 3 })).toBe("sem_votos")
  })
})

describe("quem pode votar", () => {
  it("exige presença só quando a presença foi registrada", () => {
    expect(podeVotar(undefined, false)).toBe(true)
    expect(podeVotar("presente", true)).toBe(true)
    expect(podeVotar("ausente", true)).toBe(false)
    expect(podeVotar(undefined, true)).toBe(false)
  })
})
