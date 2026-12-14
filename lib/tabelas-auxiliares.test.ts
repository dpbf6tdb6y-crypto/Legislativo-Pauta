import { describe, it, expect } from 'vitest'
import { TABELAS_AUXILIARES, ehTabelaAuxiliar, validarOpcaoAuxiliar } from './tabelas-auxiliares'

describe('lista de tabelas', () => {
  it('são 15, com chave única começando por aux_', () => {
    expect(TABELAS_AUXILIARES).toHaveLength(15)
    const chaves = TABELAS_AUXILIARES.map(t => t.tipo)
    expect(new Set(chaves).size).toBe(15)
    expect(chaves.every(c => c.startsWith('aux_'))).toBe(true)
  })
  it('não há bancada nem bloco parlamentar (a Câmara Municipal não tem)', () => {
    expect(TABELAS_AUXILIARES.some(t => /bancada|bloco/i.test(t.tipo + t.rotulo))).toBe(false)
  })
  it('reconhece só as chaves da lista', () => {
    expect(ehTabelaAuxiliar('aux_orgao')).toBe(true)
    expect(ehTabelaAuxiliar('origem')).toBe(false)
  })
})

describe('validar opção', () => {
  it('aceita nome simples e recusa vazio, longo e tabela desconhecida', () => {
    expect(validarOpcaoAuxiliar('aux_orgao', { nome: ' Plenário ' })).toBeNull()
    expect(validarOpcaoAuxiliar('aux_orgao', { nome: '   ' })).toBe('Informe o nome')
    expect(validarOpcaoAuxiliar('aux_orgao', { nome: 'x'.repeat(201) })).toMatch(/muito longo/)
    expect(validarOpcaoAuxiliar('aux_qualquer', { nome: 'a' })).toBe('Tabela desconhecida')
  })
  it('código só onde a tabela usa, e só os valores permitidos', () => {
    expect(validarOpcaoAuxiliar('aux_assunto_materia', { nome: 'a', codigo: 'X' })).toMatch(/não usa código/)
    expect(validarOpcaoAuxiliar('aux_resultado_votacao', { nome: 'a', codigo: 'aprovado' })).toBeNull()
    expect(validarOpcaoAuxiliar('aux_resultado_votacao', { nome: 'a', codigo: 'talvez' })).toMatch(/inválido/)
    expect(validarOpcaoAuxiliar('aux_resultado_votacao', { nome: 'a' })).toBeNull()
  })
  it('segundo texto só no vínculo entre normas', () => {
    expect(validarOpcaoAuxiliar('aux_vinculo_norma', { nome: 'Altera', descricao2: 'Alterada pela' })).toBeNull()
    expect(validarOpcaoAuxiliar('aux_orgao', { nome: 'a', descricao2: 'b' })).toMatch(/segundo texto/)
  })
})
