'use client'
import { REGIMES, regimeDef, calcularPrazo, textoPrazo } from '@/lib/regime-tramitacao'

export interface RegimePrazoValor {
  regimeTramitacao: string
  prazoInicio: string // yyyy-mm-dd ou ''
  prazoDias: string   // número ou '' (= prazo padrão do regime)
}

const COR_SITUACAO = {
  no_prazo: 'bg-green-50 text-green-800 border-green-200',
  vence_hoje: 'bg-yellow-50 text-yellow-800 border-yellow-200',
  vencido: 'bg-red-50 text-red-800 border-red-200',
} as const

/** Campos de regime de tramitação e prazo, com a data final calculada. */
export default function RegimePrazo({ valor, onChange, inputClass }: {
  valor: RegimePrazoValor
  onChange: (campo: keyof RegimePrazoValor, v: string) => void
  inputClass: string
}) {
  const def = regimeDef(valor.regimeTramitacao)
  const diasManual = valor.prazoDias === '' ? null : parseInt(valor.prazoDias, 10)
  const prazo = calcularPrazo(valor.regimeTramitacao, valor.prazoInicio || null, Number.isNaN(diasManual) ? null : diasManual)
  const label = 'block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1'

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className={label}>Regime de tramitação</label>
          <select value={valor.regimeTramitacao} onChange={e => onChange('regimeTramitacao', e.target.value)} className={inputClass}>
            {REGIMES.map(r => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
          </select>
        </div>
        <div>
          <label className={label}>Início do prazo</label>
          <input type="date" value={valor.prazoInicio} onChange={e => onChange('prazoInicio', e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={label}>Prazo (dias)</label>
          <input type="number" min={0} value={valor.prazoDias} onChange={e => onChange('prazoDias', e.target.value)}
            placeholder={def.diasComissao == null ? 'Informe' : `Padrão: ${def.diasComissao}`}
            className={inputClass} />
        </div>
      </div>
      <p className="text-xs text-gray-500">{def.descricao}</p>
      {prazo ? (
        <div className={`text-sm font-medium border rounded-lg px-3 py-2 ${COR_SITUACAO[prazo.situacao]}`}>
          {textoPrazo(prazo)}
          <span className="font-normal text-xs ml-2 opacity-80">({prazo.dias} dias corridos)</span>
        </div>
      ) : (
        <p className="text-xs text-gray-400 italic">
          {!valor.prazoInicio ? 'Informe o início do prazo para calcular a data final.' : 'Informe o prazo em dias para calcular a data final.'}
        </p>
      )}
    </div>
  )
}
