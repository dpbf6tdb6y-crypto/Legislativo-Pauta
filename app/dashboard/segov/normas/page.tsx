"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { tiposNormaDisponiveis } from "@/lib/norma-juridica"
import { useOpcoesAuxiliares } from "../_components/useOpcoesAuxiliares"

type Rot = { tipo: string; numero: number; ano: number }
type Norma = { id: string; tipo: string; numero: number; ano: number; data: string; dataPublicacao: string | null; ementa: string; assunto: string | null; vinculosDe: { id: string; ativo: string; alvo: Rot }[]; vinculosPara: { id: string; passivo: string; origem: Rot }[]; segov: { id: string; tipo: string; numero: string; ano: number } | null }

export default function NormasPage() {
  const [lista, setLista] = useState<Norma[]>([])
  const [tipo, setTipo] = useState("")
  const [ano, setAno] = useState("")
  const tiposExtras = useOpcoesAuxiliares("aux_tipo_norma")
  const [vinculos, setVinculos] = useState<{ id: string; nome: string }[]>([])
  const [novo, setNovo] = useState<{ normaId: string; vinculoId: string; alvoId: string } | null>(null)
  const [erro, setErro] = useState("")
  useEffect(() => {
    fetch("/api/config-opcoes?tipo=aux_vinculo_norma").then(r => r.json()).then(r => Array.isArray(r) && setVinculos(r)).catch(() => {})
  }, [])

  async function carregar() {
    const q = new URLSearchParams(); if (tipo) q.set("tipo", tipo); if (ano) q.set("ano", ano)
    const r = await fetch(`/api/normas?${q}`).then(x => x.json()); setLista(Array.isArray(r) ? r : [])
  }
  useEffect(() => { carregar() }, [tipo, ano])

  async function excluir(id: string) {
    if (!confirm("Excluir esta norma do cadastro?")) return
    await fetch(`/api/normas/${id}`, { method: "DELETE" }); carregar()
  }
  async function ligar() {
    if (!novo) return
    setErro("")
    const res = await fetch(`/api/normas/${novo.normaId}/vinculos`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ alvoId: novo.alvoId, vinculoId: novo.vinculoId }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível ligar")
    else setNovo(null)
    carregar()
  }
  async function desligar(normaId: string, vid: string) {
    await fetch(`/api/normas/${normaId}/vinculos/${vid}`, { method: "DELETE" }); carregar()
  }
  const rot = (n: Rot) => `${n.tipo} nº ${n.numero}/${n.ano}`
  const d = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" }) : "")

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/segov" className="text-gray-400 hover:text-gray-600 text-sm">← Proposições</Link>
        <h1 className="text-2xl font-bold text-gray-800">Normas jurídicas</h1>
      </div>
      <div className="flex gap-2 mb-4">
        <select value={tipo} onChange={e => setTipo(e.target.value)} className="border border-gray-300 rounded px-2 py-1 text-sm">
          <option value="">Todos os tipos</option>{tiposNormaDisponiveis(tiposExtras).map(t => <option key={t}>{t}</option>)}
        </select>
        <input value={ano} onChange={e => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Ano" className="border border-gray-300 rounded px-2 py-1 text-sm w-24" />
      </div>
      <p className="text-xs text-gray-400 mb-3">Para cadastrar uma norma, abra a proposição aprovada e use "Gerar norma a partir desta proposição".</p>
      {erro && <p className="text-xs text-red-600 mb-2">{erro}</p>}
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
            {n.assunto && <p className="text-xs text-gray-400 mt-1">Assunto: {n.assunto}</p>}
            {(n.vinculosDe.length > 0 || n.vinculosPara.length > 0) && (
              <ul className="text-xs text-gray-700 mt-2 space-y-0.5">
                {n.vinculosDe.map(v => <li key={v.id}>{v.ativo} <b>{rot(v.alvo)}</b> <button onClick={() => desligar(n.id, v.id)} className="text-red-600 ml-1">remover</button></li>)}
                {n.vinculosPara.map(v => <li key={v.id}>{v.passivo} <b>{rot(v.origem)}</b> <button onClick={() => desligar(n.id, v.id)} className="text-red-600 ml-1">remover</button></li>)}
              </ul>
            )}
            {vinculos.length > 0 && novo?.normaId !== n.id && (
              <button onClick={() => setNovo({ normaId: n.id, vinculoId: "", alvoId: "" })} className="text-xs text-blue-700 mt-2">+ ligar a outra norma</button>
            )}
            {novo?.normaId === n.id && (
              <div className="flex flex-wrap gap-2 mt-2 items-center">
                <select value={novo.vinculoId} onChange={e => setNovo({ ...novo, vinculoId: e.target.value })} className="border border-gray-300 rounded px-2 py-1 text-xs">
                  <option value="">Vínculo…</option>{vinculos.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
                </select>
                <select value={novo.alvoId} onChange={e => setNovo({ ...novo, alvoId: e.target.value })} className="border border-gray-300 rounded px-2 py-1 text-xs">
                  <option value="">Norma…</option>{lista.filter(o => o.id !== n.id).map(o => <option key={o.id} value={o.id}>{rot(o)}</option>)}
                </select>
                <button disabled={!novo.vinculoId || !novo.alvoId} onClick={ligar} className="text-xs bg-green-600 text-white rounded px-2 py-1 disabled:opacity-40">Ligar</button>
                <button onClick={() => setNovo(null)} className="text-xs text-gray-500">cancelar</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
