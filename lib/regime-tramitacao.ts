// Regimes de tramitação e prazos das comissões — Câmara Municipal de Nova Lima/MG.
//
// Fonte usada: página oficial "Passos de uma propositura" da Câmara
// (https://cmnovalima.mg.gov.br/passos-de-uma-propositura/passos-de-uma-propositura/),
// que resume o Regimento Interno (Resolução de 30/12/1990, com alterações):
//   - Ordinária: regime padrão; comissão tem 10 dias para emitir parecer.
//   - Prioridade: LDO, LOA e PPA. A página não dá prazo próprio — fica sem
//     prazo automático até ser conferido no Regimento (informe à mão).
//   - Urgência: matéria do Executivo quando solicitada, matéria de 1/3 dos
//     vereadores quando solicitada, ou que sofreu sustação de urgência
//     especial; comissão tem 5 dias para emitir parecer.
//   - Urgência especial: apreciação imediata pelo Plenário, com parecer
//     conjunto das comissões; requerida pela Mesa, por comissão ou por 2/3
//     dos vereadores presentes. Prazo = o próprio dia.
// Os números dos artigos não estão na página e o PDF do Regimento não pôde
// ser lido daqui — conferir antes de tratar como definitivo.
// Os prazos são contados em dias corridos a partir do início informado.

export type RegimeTramitacao = 'ordinaria' | 'prioridade' | 'urgencia' | 'urgencia_especial'

export interface RegimeDef {
  valor: RegimeTramitacao
  rotulo: string
  /** Dias para a comissão emitir parecer; null = sem prazo automático. */
  diasComissao: number | null
  descricao: string
}

export const REGIMES: RegimeDef[] = [
  { valor: 'ordinaria', rotulo: 'Ordinária', diasComissao: 10,
    descricao: 'Regime padrão. Cada comissão tem 10 dias para emitir parecer.' },
  { valor: 'prioridade', rotulo: 'Prioridade', diasComissao: null,
    descricao: 'Diretrizes Orçamentárias, Orçamento Anual e Plano Plurianual. Sem prazo automático: informe os dias.' },
  { valor: 'urgencia', rotulo: 'Urgência', diasComissao: 5,
    descricao: 'Pedida pelo Executivo ou por 1/3 dos vereadores. Cada comissão tem 5 dias para emitir parecer.' },
  { valor: 'urgencia_especial', rotulo: 'Urgência especial', diasComissao: 0,
    descricao: 'Apreciação imediata, com parecer conjunto das comissões. Pedida pela Mesa, por comissão ou por 2/3 dos vereadores.' },
]

export function regimeDef(valor: string | null | undefined): RegimeDef {
  return REGIMES.find(r => r.valor === valor) ?? REGIMES[0]
}

export function rotuloRegime(valor: string | null | undefined): string {
  return regimeDef(valor).rotulo
}

export interface PrazoCalculado {
  dias: number
  dataFinal: Date
  /** Dias até o fim do prazo (negativo = vencido), contados a partir de `hoje`. */
  restantes: number
  situacao: 'no_prazo' | 'vence_hoje' | 'vencido'
}

function inicioDoDia(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/**
 * Calcula o prazo do regime. `diasManual` substitui o prazo padrão do regime.
 * Retorna null se não houver data de início ou o regime não tiver prazo.
 */
export function calcularPrazo(
  regime: string | null | undefined,
  inicio: Date | string | null | undefined,
  diasManual?: number | null,
  hoje: Date = new Date(),
): PrazoCalculado | null {
  if (!inicio) return null
  const ini = inicioDoDia(new Date(inicio))
  if (isNaN(ini.getTime())) return null
  const dias = diasManual ?? regimeDef(regime).diasComissao
  if (dias == null || dias < 0) return null
  const dataFinal = new Date(ini.getTime() + dias * 86400000)
  const restantes = Math.round((dataFinal.getTime() - inicioDoDia(hoje).getTime()) / 86400000)
  const situacao = restantes < 0 ? 'vencido' : restantes === 0 ? 'vence_hoje' : 'no_prazo'
  return { dias, dataFinal, restantes, situacao }
}

export function textoPrazo(p: PrazoCalculado): string {
  const data = p.dataFinal.toLocaleDateString('pt-BR', { timeZone: 'UTC' })
  if (p.situacao === 'vencido') return `Prazo vencido em ${data} (há ${-p.restantes} dia${p.restantes === -1 ? '' : 's'})`
  if (p.situacao === 'vence_hoje') return `Prazo vence hoje (${data})`
  return `Prazo até ${data} (faltam ${p.restantes} dia${p.restantes === 1 ? '' : 's'})`
}

/** Lê regime/prazo do corpo de uma requisição, já validado, para gravar no banco. */
export function camposRegime(body: any): { regimeTramitacao: RegimeTramitacao; prazoInicio: Date | null; prazoDias: number | null } {
  const valido = REGIMES.some(r => r.valor === body?.regimeTramitacao)
  const dias = body?.prazoDias === '' || body?.prazoDias == null ? null : parseInt(body.prazoDias, 10)
  const inicio = body?.prazoInicio ? new Date(body.prazoInicio) : null
  return {
    regimeTramitacao: valido ? body.regimeTramitacao : 'ordinaria',
    prazoInicio: inicio && !isNaN(inicio.getTime()) ? inicio : null,
    prazoDias: dias != null && !isNaN(dias) && dias >= 0 ? dias : null,
  }
}
