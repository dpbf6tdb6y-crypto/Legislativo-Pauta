"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePermissao } from "@/lib/usePermissao"
import { rotuloProtocolo } from "@/lib/protocolo"
import { useOpcoesAuxiliares } from "../_components/useOpcoesAuxiliares"

type Protocolo = { id: string; numero: number; ano: number; data: string; tipo: string | null; assunto: string; criadoPor: string | null; segov: { id: string; tipo: string; numero: string; ano: number } | null }

export default function ProtocoloPage() {
  const podeCriar = usePermissao("podeCriar")
  const tipos = useOpcoesAuxiliares("aux_tipo_documento")
  const [lista, setLista] = useState<Protocolo[]>([])
  const [assunto, setAssunto] = useState("")
  const [tipo, setTipo] = useState("")
  const [segovId, setSegovId] = useState("")
  const [props, setProps] = useState<{ id: string; tipo: string; numero: string; ano: number }[]>([])
  const [erro, setErro] = useState("")
  const [ultimo, setUltimo] = useState("")

  async function carregar() { const r = await fetch("/api/protocolo").then(x => x.json()); setLista(Array.isArray(r) ? r : []) }
  useEffect(() => {
    carregar()
    fetch("/api/segov").then(r => r.json()).then(r => Array.isArray(r) && setProps(r)).catch(() => {})
  }, [])

  async function gerar() {
    setErro(""); setUltimo("")
    const res = await fetch("/api/protocolo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assunto, tipo, segovId }) })
    const r = await res.json().catch(() => ({}))
    if (!res.ok) setErro(r.error || "Não foi possível protocolar")
    else { setUltimo(rotuloProtocolo(r)); setAssunto(""); setTipo(""); setSegovId("") }
    carregar()
  }
  const campo = "border border-gray-300 rounded px-3 py-2 text-sm"

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center gap-3 mb-2">
        <Link href="/dashboard/segov" className="text-gray-400 hover:text-gray-600 text-sm">← Proposições</Link>
        <h1 className="text-2xl font-bold text-gray-800">Protocolo</h1>
      </div>
      <p className="text-xs text-gray-400 mb-4">Numeração sequencial por ano. Não registre dados pessoais no assunto.</p>
      {podeCriar && (
        <div className="bg-white rounded-xl shadow-sm p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={assunto} onChange={e => setAssunto(e.target.value)} placeholder="Assunto do protocolo" className={campo + " sm:col-span-3"} />
          {tipos.length > 0 && (
            <select value={tipo} onChange={e => setTipo(e.target.value)} className={campo}>
              <option value="">Tipo de documento (opcional)…</option>{tipos.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          <select value={segovId} onChange={e => setSegovId(e.target.value)} className={campo + (tipos.length ? "" : " sm:col-span-2")}>
            <option value="">Proposição relacionada (opcional)…</option>{props.slice(0, 300).map(p => <option key={p.id} value={p.id}>{p.tipo} {p.numero}/{p.ano}</option>)}
          </select>
          <button disabled={!assunto.trim()} onClick={gerar} className="rounded bg-green-600 text-white text-sm disabled:opacity-40">Gerar número</button>
          {ultimo && <p className="text-sm text-green-700 sm:col-span-3">Protocolo gerado: <b>{ultimo}</b></p>}
          {erro && <p className="text-xs text-red-600 sm:col-span-3">{erro}</p>}
        </div>
      )}
      <div className="space-y-2">
        {lista.length === 0 && <p className="text-sm text-gray-400">Nenhum protocolo registrado.</p>}
        {lista.map(p => (
          <div key={p.id} className="bg-white rounded-xl shadow-sm px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-gray-800">{rotuloProtocolo(p)}</b>
              {p.tipo && <span className="text-xs bg-gray-100 rounded-full px-2 py-0.5">{p.tipo}</span>}
              <span className="text-xs text-gray-500">{new Date(p.data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{p.criadoPor ? ` · ${p.criadoPor}` : ""}</span>
              {p.segov && <Link href={`/dashboard/segov/${p.segov.id}/editar`} className="text-xs text-blue-700 ml-auto">{p.segov.tipo} {p.segov.numero}/{p.segov.ano}</Link>}
            </div>
            <p className="text-xs text-gray-600 mt-1">{p.assunto}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
