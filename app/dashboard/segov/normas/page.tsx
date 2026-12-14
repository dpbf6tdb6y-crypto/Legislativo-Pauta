"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { TIPOS_NORMA } from "@/lib/norma-juridica"

type Norma = { id: string; tipo: string; numero: number; ano: number; data: string; dataPublicacao: string | null; ementa: string; segov: { id: string; tipo: string; numero: string; ano: number } | null }

export default function NormasPage() {
  const [lista, setLista] = useState<Norma[]>([])
  const [tipo, setTipo] = useState("")
  const [ano, setAno] = useState("")

  async function carregar() {
    const q = new URLSearchParams(); if (tipo) q.set("tipo", tipo); if (ano) q.set("ano", ano)
    const r = await fetch(`/api/normas?${q}`).then(x => x.json()); setLista(Array.isArray(r) ? r : [])
  }
  useEffect(() => { carregar() }, [tipo, ano])

  async function excluir(id: string) {
    if (!confirm("Excluir esta norma do cadastro?")) return
    await fetch(`/api/normas/${id}`, { method: "DELETE" }); carregar()
  }
  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "")

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/segov" className="text-gray-400 hover:text-gray-600 text-sm">← Proposições</Link>
        <h1 className="text-2xl font-bold text-gray-800">Normas jurídicas</h1>
      </div>
      <div className="flex gap-2 mb-4">
        <select value={tipo} onChange={e => setTipo(e.target.value)} className="border border-gray-300 rounded px-2 py-1 text-sm">
          <option value="">Todos os tipos</option>{TIPOS_NORMA.map(t => <option key={t}>{t}</option>)}
        </select>
        <input value={ano} onChange={e => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Ano" className="border border-gray-300 rounded px-2 py-1 text-sm w-24" />
      </div>
      <p className="text-xs text-gray-400 mb-3">Para cadastrar uma norma, abra a proposição aprovada e use "Gerar norma a partir desta proposição".</p>
      <div className="space-y-2">
        {lista.length === 0 && <p className="text-sm text-gray-400">Nenhuma norma cadastrada.</p>}
        {lista.map(n => (
          <div key={n.id} className="bg-white rounded-xl shadow-sm px-5 py-3">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-gray-800">{n.tipo} nº {n.numero}/{n.ano}</span>
              <span className="text-xs text-gray-500">de {d(n.data)}{n.dataPublicacao ? ` · publicada em ${d(n.dataPublicacao)}` : ""}</span>
              {n.segov && <Link href={`/dashboard/segov/${n.segov.id}/editar`} className="text-xs text-blue-700 ml-auto">{n.segov.tipo} {n.segov.numero}/{n.segov.ano}</Link>}
              <button onClick={() => excluir(n.id)} className={`text-xs text-red-600 ${n.segov ? "" : "ml-auto"}`}>excluir</button>
            </div>
            <p className="text-xs text-gray-600 mt-1">{n.ementa}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
