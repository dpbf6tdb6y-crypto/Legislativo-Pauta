"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePermissao } from "@/lib/usePermissao"
import { useOpcoesAuxiliares } from "@/app/dashboard/segov/_components/useOpcoesAuxiliares"

type Audiencia = {
  id: string; tipo: string | null; titulo: string; data: string; local: string | null; observacao: string | null
  comissao: { id: string; nome: string } | null; segov: { id: string; tipo: string; numero: string; ano: number } | null
}
const vazio = { tipo: "", titulo: "", data: "", local: "", comissaoId: "", segovId: "", observacao: "" }

export default function AudienciasPage() {
  const podeCriar = usePermissao("podeCriar")
  const podeExcluir = usePermissao("podeExcluir")
  const tipos = useOpcoesAuxiliares("aux_tipo_audiencia")
  const [lista, setLista] = useState<Audiencia[]>([])
  const [comissoes, setComissoes] = useState<{ id: string; nome: string }[]>([])
  const [props, setProps] = useState<{ id: string; tipo: string; numero: string; ano: number }[]>([])
  const [f, setF] = useState(vazio)
  const [erro, setErro] = useState("")

  async function carregar() {
    const r = await fetch("/api/audiencias").then(x => x.json()); setLista(Array.isArray(r) ? r : [])
  }
  useEffect(() => {
    carregar()
    fetch("/api/comissoes").then(r => r.json()).then(r => Array.isArray(r) && setComissoes(r)).catch(() => {})
    fetch("/api/segov").then(r => r.json()).then(r => Array.isArray(r) && setProps(r)).catch(() => {})
  }, [])

  async function salvar() {
    setErro("")
    const res = await fetch("/api/audiencias", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível salvar")
    else setF(vazio)
    carregar()
  }
  async function excluir(id: string) {
    if (!confirm("Excluir esta audiência?")) return
    await fetch(`/api/audiencias/${id}`, { method: "DELETE" }); carregar()
  }
  const d = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
  const campo = "border border-gray-300 rounded px-3 py-2 text-sm"

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/comissoes" className="text-gray-400 hover:text-gray-600 text-sm">← Comissões</Link>
        <h1 className="text-2xl font-bold text-gray-800">Audiências públicas</h1>
      </div>
      {podeCriar && (
        <div className="bg-white rounded-xl shadow-sm p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={f.titulo} onChange={e => setF({ ...f, titulo: e.target.value })} placeholder="Título ou tema" className={campo + " sm:col-span-2"} />
          <input type="datetime-local" value={f.data} onChange={e => setF({ ...f, data: e.target.value })} className={campo} />
          {tipos.length > 0 && (
            <select value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })} className={campo}>
              <option value="">Tipo (opcional)…</option>{tipos.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          <input value={f.local} onChange={e => setF({ ...f, local: e.target.value })} placeholder="Local" className={campo} />
          <select value={f.comissaoId} onChange={e => setF({ ...f, comissaoId: e.target.value })} className={campo}>
            <option value="">Comissão (opcional)…</option>{comissoes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <select value={f.segovId} onChange={e => setF({ ...f, segovId: e.target.value })} className={campo + " sm:col-span-2"}>
            <option value="">Proposição relacionada (opcional)…</option>{props.slice(0, 300).map(p => <option key={p.id} value={p.id}>{p.tipo} {p.numero}/{p.ano}</option>)}
          </select>
          <button disabled={!f.titulo.trim() || !f.data} onClick={salvar} className="rounded bg-green-600 text-white text-sm disabled:opacity-40">Cadastrar</button>
          {erro && <p className="text-xs text-red-600 sm:col-span-3">{erro}</p>}
        </div>
      )}
      <div className="space-y-2">
        {lista.length === 0 && <p className="text-sm text-gray-400">Nenhuma audiência cadastrada.</p>}
        {lista.map(a => (
          <div key={a.id} className="bg-white rounded-xl shadow-sm px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-gray-800">{a.titulo}</b>
              {a.tipo && <span className="text-xs bg-gray-100 rounded-full px-2 py-0.5">{a.tipo}</span>}
              <span className="text-xs text-gray-500">{d(a.data)}{a.local ? ` · ${a.local}` : ""}</span>
              {podeExcluir && <button onClick={() => excluir(a.id)} className="text-xs text-red-600 ml-auto">excluir</button>}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {a.comissao && <>Comissão: {a.comissao.nome}</>}
              {a.segov && <> · <Link href={`/dashboard/segov/${a.segov.id}/editar`} className="text-blue-700">{a.segov.tipo} {a.segov.numero}/{a.segov.ano}</Link></>}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
