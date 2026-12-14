"use client"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"

type Reuniao = { id: string; data: string; hora: string | null; local: string | null; status: string; comissao: { id: string; nome: string; sigla: string | null }; _count: { itens: number } }
type Comissao = { id: string; nome: string; sigla?: string }

const COR: Record<string, string> = { agendada: "bg-green-100 text-green-700", realizada: "bg-gray-100 text-gray-600", cancelada: "bg-red-100 text-red-700" }

export default function ReunioesComissaoPage() {
  const [lista, setLista] = useState<Reuniao[]>([])
  const [comissoes, setComissoes] = useState<Comissao[]>([])
  const [form, setForm] = useState({ comissaoId: "", data: new Date().toISOString().slice(0, 10), hora: "", local: "" })
  const [erro, setErro] = useState("")

  const carregar = useCallback(async () => {
    const [r, c] = await Promise.all([fetch("/api/comissoes/reunioes").then(x => x.json()), fetch("/api/comissoes").then(x => x.json())])
    setLista(Array.isArray(r) ? r : []); setComissoes(Array.isArray(c) ? c : [])
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function criar() {
    setErro("")
    const res = await fetch("/api/comissoes/reunioes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível criar")
    else setForm(f => ({ ...f, hora: "", local: "" }))
    carregar()
  }

  const inp = "border border-gray-300 rounded-lg px-3 py-2 text-sm"
  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/sessoes" className="text-gray-400 hover:text-gray-600 text-sm">← Sessões</Link>
        <h1 className="text-2xl font-bold text-gray-800">Reuniões de comissão</h1>
      </div>
      <div className="bg-white rounded-xl shadow-sm p-4 mb-6 grid grid-cols-1 sm:grid-cols-5 gap-2">
        <select value={form.comissaoId} onChange={e => setForm({ ...form, comissaoId: e.target.value })} className={inp}>
          <option value="">Comissão…</option>
          {comissoes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <input type="date" value={form.data} onChange={e => setForm({ ...form, data: e.target.value })} className={inp} />
        <input type="time" value={form.hora} onChange={e => setForm({ ...form, hora: e.target.value })} className={inp} />
        <input value={form.local} onChange={e => setForm({ ...form, local: e.target.value })} placeholder="Local" className={inp} />
        <button onClick={criar} disabled={!form.comissaoId} className="bg-green-600 text-white rounded-lg text-sm disabled:opacity-40">Nova reunião</button>
        {erro && <p className="text-xs text-red-600 sm:col-span-5">{erro}</p>}
      </div>
      <div className="space-y-2">
        {lista.length === 0 && <p className="text-sm text-gray-400">Nenhuma reunião cadastrada.</p>}
        {lista.map(r => (
          <Link key={r.id} href={`/dashboard/sessoes/reunioes/${r.id}`} className="block bg-white rounded-xl shadow-sm px-5 py-3 hover:bg-gray-50">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-gray-800">{r.comissao.nome}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${COR[r.status] ?? ""}`}>{r.status}</span>
              <span className="text-xs text-gray-500 ml-auto">{new Date(r.data).toLocaleDateString("pt-BR", { timeZone: "UTC" })}{r.hora ? ` às ${r.hora}` : ""}{r.local ? ` · ${r.local}` : ""} · {r._count.itens} item(s)</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
