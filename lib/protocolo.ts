// Protocolo numerado: um número sequencial por ano para tudo o que é protocolado na Casa.
export function proximoNumeroProtocolo(numerosDoAno: number[]): number {
  return (numerosDoAno.length ? Math.max(...numerosDoAno) : 0) + 1
}

export const rotuloProtocolo = (p: { numero: number; ano: number }) => `${String(p.numero).padStart(4, "0")}/${p.ano}`
