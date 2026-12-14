// PDFs das proposições do cadastro (texto original e documentos acessórios) e matérias anexadas.
// Mesmo modelo dos anexos da Gestão $$$: arquivo com o hash do conteúdo como nome, conferido ao abrir.
import fs from 'fs'
import path from 'path'
import { sha256, validarPdf } from '@/lib/financas/documentos/anexos'

export const TIPOS_ANEXO = ['texto_original', 'acessorio'] as const
export type TipoAnexo = typeof TIPOS_ANEXO[number]
export const MAX_ACESSORIOS = 20

const dadosDir = () => process.env.FIN_DADOS_DIR || path.resolve('dados-financas')

function caminho(hash: string) {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('caminho inválido')
  return path.join(dadosDir(), 'legislativo', 'anexos', `${hash}.pdf`)
}

export const nomeSeguro = (n: string) => (n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 150) || 'documento.pdf')

/** Valida o PDF e grava no disco. Devolve o hash. */
export function gravarPdf(buf: Buffer, nome: string): string {
  validarPdf(buf, nome)
  const hash = sha256(buf)
  const arq = caminho(hash)
  fs.mkdirSync(path.dirname(arq), { recursive: true })
  if (!fs.existsSync(arq)) fs.writeFileSync(arq, buf, { flag: 'wx' })
  else if (sha256(fs.readFileSync(arq)) !== hash) fs.writeFileSync(arq, buf)
  return hash
}

/** Lê o arquivo e confere o hash. */
export function lerPdf(hash: string): Buffer {
  const buf = fs.readFileSync(caminho(hash))
  if (sha256(buf) !== hash) throw new Error('Arquivo alterado no disco: não confere com o registro')
  return buf
}

/** Regras para anexar uma matéria a outra. `pares` são os vínculos que já existem (principal -> anexada). */
export function validarAnexada(principalId: string, anexadaId: string, pares: { segovId: string; anexadaId: string }[]): string | null {
  if (!anexadaId) return 'Escolha a matéria a anexar'
  if (principalId === anexadaId) return 'Uma matéria não pode ser anexada a ela mesma'
  if (pares.some(p => p.segovId === principalId && p.anexadaId === anexadaId)) return 'Esta matéria já está anexada'
  if (pares.some(p => p.segovId === anexadaId && p.anexadaId === principalId)) return 'A outra matéria já tem esta como anexada'
  // a matéria escolhida já é anexada de outra: evita cadeia de anexações
  if (pares.some(p => p.anexadaId === anexadaId)) return 'Esta matéria já está anexada a outra'
  // a principal já é anexada de outra: o vínculo deve ser feito na matéria principal
  if (pares.some(p => p.anexadaId === principalId)) return 'Esta matéria é anexada de outra; faça o vínculo na matéria principal'
  return null
}
