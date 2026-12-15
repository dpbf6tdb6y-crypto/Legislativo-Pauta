"use client"
import { useEffect, useState } from "react"
import { VotacaoNominal } from "./PresencaVotacao"

export type ItemCadastro = {
  id: string; origem: "segov" | "requerimento"; refId: string; secao: string; ordem: number
  resultado: string | null; aplicado: boolean; observacoes?: string | null
  tipo: string; numero: string; ano: number; texto: string; autor: string
}

const RESULTADOS = [
  { v: "", l: "Sem resultado" },
  { v: "aprovado", l: "Aprovado" },
  { v: "reprovado", l: "Reprovado" },
  { v: "adiado", l: "Adiado" },
  { v: "retirado", l: "Retirado" },
]

type Opcao = { id: string; tipo: string; numero: string; ano: number; texto: string }

/** Itens do cadastro de proposições (Segov) e de requerimentos dentro de uma parte da pauta. */
export function ListaCadastro({ sessaoId, itens, aberta, onMudou }: { sessaoId: string; itens: ItemCadastro[]; aberta: boolean; onMudou: () => void }) {
  // motivos de retirada cadastrados em Configurações; vazio = texto livre
  const [motivos, setMotivos] = useState<string[]>([])
  useEffect(() => {
    fetch("/api/config-opcoes?tipo=aux_motivo_retirada").then(r => r.json())
      .then(d => setMotivos(Array.isArray(d) ? d.map((o: { nome: string }) => o.nome) : [])).catch(() => {})
  }, [])
  async function motivo(id: string, texto: string) {
    await fetch(`/api/pauta/cadastro/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ observacoes: texto }),
    })
  }
  async function resultado(id: string, valor: string) {
    await fetch(`/api/pauta/cadastro/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resultado: valor }),
    })
    onMudou()
  }
  async function remover(id: string) {
    if (!confirm("Tirar este item da pauta?")) return
    await fetch(`/api/pauta/cadastro/${id}`, { method: "DELETE" })
    onMudou()
  }
  return (
    <>
      {itens.map(i => (
        <div key={i.id} className="px-5 py-3 flex items-start gap-3 border-b border-gray-50">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-800">{i.tipo} {i.numero}/{i.ano}</p>
            <p className="text-xs text-gray-600">{i.texto}</p>
            {i.autor && <p className="text-xs text-gray-400">{i.autor}</p>}
            {i.resultado === "retirado" && (aberta ? (
              <>
                <input defaultValue={i.observacoes ?? ""} onBlur={e => motivo(i.id, e.target.value)} placeholder="Motivo da retirada"
                  list={motivos.length ? "motivos-retirada" : undefined} className="mt-1 border border-gray-300 rounded px-2 py-0.5 text-xs w-full max-w-sm" />
                {motivos.length > 0 && <datalist id="motivos-retirada">{motivos.map(m => <option key={m} value={m} />)}</datalist>}
              </>
            ) : i.observacoes ? <p className="text-xs text-gray-500">Motivo: {i.observacoes}</p> : null)}
            <VotacaoNominal sessaoId={sessaoId} origem={i.origem} refId={i.refId} aberta={aberta} onResultado={r => resultado(i.id, r)} />
          </div>
          {aberta ? (
            <>
              <select value={i.resultado ?? ""} onChange={e => resultado(i.id, e.target.value)}
                className="border border-gray-300 rounded px-2 py-1 text-xs">
                {RESULTADOS.map(r => <option key={r.v} value={r.v}>{r.l}</option>)}
              </select>
              <button onClick={() => remover(i.id)} className="text-xs text-red-600 hover:underline">Tirar</button>
            </>
          ) : (
            <span className="text-xs text-gray-500">{RESULTADOS.find(r => r.v === (i.resultado ?? ""))?.l}</span>
          )}
        </div>
      ))}
    </>
  )
}

/** Escolhe itens do cadastro para pôr na pauta. */
export function AdicionarCadastro({ sessaoId, secao, origem, onMudou }: {
  sessaoId: string; secao: string; origem: "segov" | "requerimento"; onMudou: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [busca, setBusca] = useState("")
  const [marcados, setMarcados] = useState<Set<string>>(new Set())

  async function abrir() {
    setAberto(true)
    const res = await fetch(origem === "segov" ? "/api/segov" : "/api/requerimentos")
    const dados = await res.json()
    setOpcoes((Array.isArray(dados) ? dados : []).map((d: any) => ({
      id: d.id, tipo: d.tipo, numero: d.numero, ano: d.ano, texto: d.ementa ?? d.descricao ?? "",
    })))
  }
  async function adicionar() {
    await fetch("/api/pauta/cadastro", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessaoId, origem, secao, ids: Array.from(marcados) }),
    })
    setMarcados(new Set()); setAberto(false); onMudou()
  }

  if (!aberto) {
    return (
      <div className="px-5 py-2">
        <button onClick={abrir} className="text-xs text-blue-700 hover:underline">
          + Adicionar {origem === "segov" ? "proposição do cadastro" : "requerimento, moção ou indicação"}
        </button>
      </div>
    )
  }
  const q = busca.trim().toLowerCase()
  const lista = opcoes.filter(o => !q || `${o.tipo} ${o.numero}/${o.ano} ${o.texto}`.toLowerCase().includes(q)).slice(0, 50)
  return (
    <div className="px-5 py-3 bg-gray-50 border-b border-gray-100">
      <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por número ou texto"
        className="w-full border border-gray-300 rounded px-2 py-1 text-sm mb-2" />
      <div className="max-h-56 overflow-y-auto bg-white border border-gray-200 rounded">
        {lista.map(o => (
          <label key={o.id} className="flex items-start gap-2 px-2 py-1.5 text-xs border-b border-gray-50 cursor-pointer">
            <input type="checkbox" checked={marcados.has(o.id)} onChange={e => {
              const n = new Set(marcados); e.target.checked ? n.add(o.id) : n.delete(o.id); setMarcados(n)
            }} />
            <span><b>{o.tipo} {o.numero}/{o.ano}</b> — {o.texto.slice(0, 140)}</span>
          </label>
        ))}
        {lista.length === 0 && <p className="px-2 py-2 text-xs text-gray-400">Nada encontrado.</p>}
      </div>
      <div className="flex gap-2 mt-2">
        <button onClick={adicionar} disabled={marcados.size === 0}
          className="bg-green-600 text-white px-3 py-1 rounded text-xs disabled:opacity-40">Adicionar {marcados.size || ""}</button>
        <button onClick={() => setAberto(false)} className="text-xs text-gray-500">Cancelar</button>
      </div>
    </div>
  )
}
