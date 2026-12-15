// Ficha da Casa: dados institucionais da Câmara (nada de dados pessoais de parlamentares).
export const CAMPOS_FICHA = [
  { chave: "nome", rotulo: "Nome da Casa" },
  { chave: "endereco", rotulo: "Endereço" },
  { chave: "telefone", rotulo: "Telefone" },
  { chave: "email", rotulo: "E-mail institucional" },
  { chave: "horario", rotulo: "Horário de atendimento" },
  { chave: "site", rotulo: "Sítio na internet" },
] as const
export type ChaveFicha = (typeof CAMPOS_FICHA)[number]["chave"]
export const TIPO_FICHA = "ficha_casa"

/** Mantém só os campos conhecidos, com texto aparado e limitado. */
export function limparFicha(entrada: Record<string, unknown>): Record<ChaveFicha, string> {
  const r = {} as Record<ChaveFicha, string>
  for (const c of CAMPOS_FICHA) r[c.chave] = String(entrada?.[c.chave] ?? "").trim().slice(0, 300)
  return r
}
