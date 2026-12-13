import { describe, it, expect } from 'vitest'
import { calcularPrazo, regimeDef, textoPrazo } from './regime-tramitacao'

const hoje = new Date('2026-12-13T15:00:00Z')

describe('regime de tramitação', () => {
  it('ordinária dá 10 dias e urgência 5', () => {
    expect(calcularPrazo('ordinaria', '2026-12-10', null, hoje)?.dataFinal.toISOString().slice(0, 10)).toBe('2026-12-20')
    expect(calcularPrazo('urgencia', '2026-12-10', null, hoje)?.dataFinal.toISOString().slice(0, 10)).toBe('2026-12-15')
  })
  it('urgência especial vence no próprio dia', () => {
    const p = calcularPrazo('urgencia_especial', '2026-12-13', null, hoje)!
    expect(p.situacao).toBe('vence_hoje')
  })
  it('prioridade sem dias manuais não tem prazo; com dias manuais tem', () => {
    expect(calcularPrazo('prioridade', '2026-12-10', null, hoje)).toBeNull()
    expect(calcularPrazo('prioridade', '2026-12-10', 30, hoje)?.restantes).toBe(27)
  })
  it('marca vencido e escreve o texto', () => {
    const p = calcularPrazo('urgencia', '2026-12-01', null, hoje)!
    expect(p.situacao).toBe('vencido')
    expect(textoPrazo(p)).toBe('Prazo vencido em 06/12/2026 (há 7 dias)')
  })
  it('sem início não calcula; regime desconhecido vira ordinária', () => {
    expect(calcularPrazo('urgencia', null, null, hoje)).toBeNull()
    expect(regimeDef('xyz').valor).toBe('ordinaria')
  })
})
