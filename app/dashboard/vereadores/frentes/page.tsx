"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePermissao } from "@/lib/usePermissao"

type Pessoa = { id: string; nome: string; apelido?: string | null }
type Frente = { id: string; nome: string; descricao: string | null; ativa: boolean; membros: { id: string; vereador: Pessoa }[] }

export default function FrentesPage() {
  const pode = usePermissao("podeGerenciarVereadores")
  const [frentes, setFrentes] = useState<Frente[]>([])
  const [vereadores, setVereadores] = useState<Pessoa[]>([])
  const [nome, setNome] = useState("")
  const [descricao, setDescricao] = useState("")
  const [editando, setEditando] = useState<string | null>(null)
  const [erro, setErro] = useState("")

  async function carregar() {
    const [f, v] = await Promise.all([fetch("/api/frentes").then(r => r.json()), fetch("/api/vereadores").then(r => r.json())])
    setFrentes(Array.isArray(f) ? f : [])
    setVereadores((Array.isArray(v) ? v : []).filter((x: any) => x.ativo && x.poder === "legislativo"))
  }
  useEffect(() => { carregar() }, [])

  const rotulo = (p: Pessoa) => p.apelido || p.nome

  async function criar() {
    setErro("")
    const res = await fetch("/api/frentes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome, descricao }) })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível criar")
    else { setNome(""); setDescricao("") }
    carregar()
  }
  async function salvarMembros(f: Frente, ids: string[]) {
    await fetch(`/api/frentes/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vereadorIds: ids }) })
    carregar()
  }
  async function alternar(f: Frente) {
    await fetch(`/api/frentes/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativa: !f.ativa }) })
    carregar()
  }
  async function excluir(f: Frente) {
    if (!confirm(`Excluir a frente "${f.nome}"? Os vereadores continuam cadastrados.`)) return
    await fetch(`/api/frentes/${f.id}`, { method: "DELETE" }); carregar()
  }

  return (
    <div className="p-6 max-w-4xl">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/vereadores" className="text-gray-400 hover:text-gray-600 text-sm">← Vereadores</Link>
        <h1 className="text-2xl font-bold text-gray-800">Frentes parlamentares</h1>
      </div>
      {pode && (
        <div className="bg-white rounded-xl shadow-sm p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome da frente" className="border border-gray-300 rounded px-3 py-2 text-sm" />
          <input value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Descrição (opcional)" className="border border-gray-300 rounded px-3 py-2 text-sm" />
          <button disabled={!nome.trim()} onClick={criar} className="rounded bg-green-600 text-white text-sm disabled:opacity-40">Criar frente</button>
          {erro && <p className="text-xs text-red-600 sm:col-span-3">{erro}</p>}
        </div>
      )}
      <div className="space-y-3">
        {frentes.length === 0 && <p className="text-sm text-gray-400">Nenhuma frente cadastrada.</p>}
        {frentes.map(f => {
          const ids = f.membros.map(m => m.vereador.id)
          return (
            <div key={f.id} className={`bg-white rounded-xl shadow-sm p-4 ${f.ativa ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                <b className="text-gray-800">{f.nome}</b>
                {!f.ativa && <span className="text-xs bg-gray-200 text-gray-500 rounded px-2">Inativa</span>}
                {pode && (
                  <span className="ml-auto flex gap-3 text-xs">
                    <button onClick={() => setEditando(editando === f.id ? null : f.id)} className="text-blue-700">{editando === f.id ? "fechar" : "membros"}</button>
                    <button onClick={() => alternar(f)} className="text-orange-700">{f.ativa ? "desativar" : "reativar"}</button>
                    <button onClick={() => excluir(f)} className="text-red-600">excluir</button>
                  </span>
                )}
              </div>
              {f.descricao && <p className="text-xs text-gray-500 mt-1">{f.descricao}</p>}
              <p className="text-xs text-gray-600 mt-2">{f.membros.length ? f.membros.map(m => rotulo(m.vereador)).join(", ") : "Sem membros."}</p>
              {editando === f.id && pode && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {vereadores.map(v => (
                    <label key={v.id} className="text-xs flex items-center gap-1 bg-gray-50 rounded px-2 py-1">
                      <input type="checkbox" checked={ids.includes(v.id)} onChange={e => salvarMembros(f, e.target.checked ? [...ids, v.id] : ids.filter(i => i !== v.id))} />
                      {rotulo(v)}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
