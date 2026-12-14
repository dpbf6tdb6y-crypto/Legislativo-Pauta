// Prazo de guarda dos e-mails de quem acompanha uma proposição (LGPD): 12 meses,
// aviso aos administradores 30 dias antes e renovação por mais 12 meses.

export const MESES_GUARDA = 12
export const DIAS_AVISO = 30

/** Soma meses sem estourar o dia (31/08 + 6 meses = 28/02 ou 29/02, nunca 03/03). */
export function somarMeses(data: Date, meses: number): Date {
  const d = new Date(data.getTime())
  const dia = d.getUTCDate()
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + meses)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return d
}

export const prazoInicial = (agora: Date) => somarMeses(agora, MESES_GUARDA)

/** Renovar soma 12 meses ao vencimento atual; se já tinha vencido, conta a partir de hoje. */
export const renovar = (venceEm: Date, agora: Date) => somarMeses(venceEm > agora ? venceEm : agora, MESES_GUARDA)

export const vencido = (venceEm: Date, agora: Date) => venceEm <= agora

export type Prazo = { id: string; venceEm: Date; avisadoEm: Date | null }

/** Separa quem já venceu (apagar) de quem vence em até 30 dias e ainda não foi avisado (avisar). */
export function classificar(lista: Prazo[], agora: Date): { vencidos: Prazo[]; aAvisar: Prazo[] } {
  const limite = new Date(agora.getTime() + DIAS_AVISO * 86400000)
  return {
    vencidos: lista.filter(p => vencido(p.venceEm, agora)),
    aAvisar: lista.filter(p => !vencido(p.venceEm, agora) && p.venceEm <= limite && !p.avisadoEm),
  }
}
