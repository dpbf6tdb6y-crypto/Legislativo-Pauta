"use client"
import { useState } from "react"
import { STATUS_VALIDOS } from "@/lib/segov-lote-constantes"

type Opcao = { id: string; tipo: string; numero: string; ano: number }

/** Ações sobre as proposições marcadas na lista: mudar o status e anexar a uma matéria principal. */
export default function AcoesLote({ ids, opcoes, aoTerminar }: { ids: string[]; opcoes: Opcao[]; aoTerminar: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [status, setStatus] = useState("")
  const [principal, setPrincipal] = useState("")
  const [msg, setMsg] = useState("")
  const [ocupado, setOcupado] = useState(false)

  async function enviar(corpo: object) {
    setOcupado(true); setMsg("")
    const res = await fetch("/api/segov/lote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, ...corpo }) })
    const r = await res.json().catch(() => ({}))
    setOcupado(false)
    if (!res.ok) { setMsg(r.error || "Não foi possível concluir"); return }
    if ("alteradas" in r) setMsg(`${r.alteradas} alterada(s), ${r.iguais} já estavam nesse status.`)
    else setMsg(`${r.anexadas} anexada(s)` + (r.recusadas?.length ? `; ${r.recusadas.length} recusada(s): ${r.recusadas[0].motivo}` : ""))
    aoTerminar()
  }

  if (!aberto) return <button onClick={() => setAberto(true)} className="text-xs font-medium text-blue-700 hover:underline px-2">Ações em lote ({ids.length})</button>
  return (
    <div className="flex flex-wrap items-center gap-2 bg-blue-50 rounded px-2 py-1">
      <select value={status} onChange={e => setStatus(e.target.value)} className="text-xs border rounded px-1 py-1">
        <option value="">Mudar status…</option>{STATUS_VALIDOS.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      <button disabled={!status || ocupado} onClick={() => { if (confirm(`Mudar ${ids.length} proposição(ões) para "${status}"?`)) enviar({ acao: "status", status }) }} className="text-xs bg-green-600 text-white rounded px-2 py-1 disabled:opacity-40">Aplicar</button>
      <select value={principal} onChange={e => setPrincipal(e.target.value)} className="text-xs border rounded px-1 py-1 max-w-[12rem]">
        <option value="">Anexar a…</option>{opcoes.filter(o => !ids.includes(o.id)).slice(0, 300).map(o => <option key={o.id} value={o.id}>{o.tipo} {o.numero}/{o.ano}</option>)}
      </select>
      <button disabled={!principal || ocupado} onClick={() => { if (confirm(`Anexar ${ids.length} matéria(s) à principal escolhida?`)) enviar({ acao: "anexar", principalId: principal }) }} className="text-xs bg-green-600 text-white rounded px-2 py-1 disabled:opacity-40">Anexar</button>
      <button onClick={() => setAberto(false)} className="text-xs text-gray-500">fechar</button>
      {msg && <span className="text-xs text-gray-700">{msg}</span>}
    </div>
  )
}
