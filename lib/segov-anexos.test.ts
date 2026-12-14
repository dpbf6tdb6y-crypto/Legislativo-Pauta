import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { gravarPdf, lerPdf, nomeSeguro, validarAnexada } from './segov-anexos'

const pdf = (extra = '') => Buffer.from(`%PDF-1.4\n${extra}\n%%EOF\n`)
let dir = ''
beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'segov-anexos-')); process.env.FIN_DADOS_DIR = dir })
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); delete process.env.FIN_DADOS_DIR })

describe('arquivo no disco', () => {
  it('grava pelo hash, lê de volta e detecta alteração', () => {
    const b = pdf('texto do projeto')
    const hash = gravarPdf(b, 'projeto.pdf')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(lerPdf(hash).equals(b)).toBe(true)
    fs.writeFileSync(path.join(dir, 'legislativo', 'anexos', `${hash}.pdf`), pdf('adulterado'))
    expect(() => lerPdf(hash)).toThrow(/não confere/)
  })
  it('recusa arquivo que não é PDF e hash fora do padrão', () => {
    expect(() => gravarPdf(Buffer.from('oi'), 'x.txt')).toThrow(/não é um PDF/)
    expect(() => lerPdf('../../etc/passwd')).toThrow(/caminho inválido/)
  })
  it('limpa caracteres perigosos do nome', () => {
    expect(nomeSeguro('../a:b*.pdf')).toBe('.._a_b_.pdf')
    expect(nomeSeguro('')).toBe('documento.pdf')
  })
})

describe('matéria anexada', () => {
  const pares = [{ segovId: 'A', anexadaId: 'B' }]
  it('aceita um vínculo novo', () => { expect(validarAnexada('A', 'C', pares)).toBeNull() })
  it('recusa ela mesma, repetida, inversa e cadeia', () => {
    expect(validarAnexada('A', 'A', pares)).toMatch(/ela mesma/)
    expect(validarAnexada('A', 'B', pares)).toMatch(/já está anexada/)
    expect(validarAnexada('B', 'A', pares)).toMatch(/já tem esta/)
    expect(validarAnexada('C', 'B', pares)).toMatch(/anexada a outra/)
    expect(validarAnexada('B', 'C', pares)).toMatch(/anexada de outra/)
    expect(validarAnexada('A', '', pares)).toMatch(/Escolha/)
  })
})
