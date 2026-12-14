"use client"
import { useCallback, useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"

type Item = { id: string; origem: string; refId: string; ordem: number; resultado: string | null; tipo: string; numero: string; ano: number; texto: string }
type Reuniao = { id: string; data: string; hora: string | null; local: string | null; status: string; observacao: string | null; comissao: { nome: string }; itens: Item[] }
type Opcao = { id: string; tipo: string; numero: string; ano: number; texto: string }

const RESULTADOS = [["", "Sem resultado"], ["favoravel", "Parecer favorável"], ["contrario", "Parecer contrário"], ["vista", "Pedido de vista"], ["adiado", "Adiado"], ["retirado", "Retirado"]]

export default function ReuniaoPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [r, setR] = useState<Reuniao | null>(null)
  const [origem, setOrigem] = useState<"segov" | "requerimento">("segov")
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [busca, setBusca] = useState("")
  const [marcados, setMarcados] = useState<Set<string>>(new Set())

  const carregar = useCallback(async () => { setR(await fetch(`/api/comissoes/reunioes/${id}`).then(x => x.json())) }, [id])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    setMarcados(new Set())
    fetch(origem === "segov" ? "/api/segov" : "/api/requerimentos").then(x => x.json()).then(d =>
      setOpcoes((Array.isArray(d) ? d : []).map((o: any) => ({ id: o.id, tipo: o.tipo, numero: o.numero, ano: o.ano, texto: o.ementa ?? o.descricao ?? "" }))))
  }, [origem])

  async function put(body: object) {
    await fetch(`/api/comissoes/reunioes/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); carregar()
  }
  async function resultado(iid: string, valor: string) {
    await fetch(`/api/comissoes/reunioes/${id}/itens/${iid}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ resultado: valor }) }); carregar()
  }
  async function tirar(iid: string) {
    await fetch(`/api/comissoes/reunioes/${id}/itens/${iid}`, { method: "DELETE" }); carregar()
  }
  async function adicionar() {
    await fetch(`/api/comissoes/reunioes/${id}/itens`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ origem, ids: Array.from(marcados) }) })
    setMarcados(new Set()); carregar()
  }
  async function excluir() {
    if (!confirm("Excluir esta reunião e a pauta dela?")) return
    await fetch(`/api/comissoes/reunioes/${id}`, { method: "DELETE" }); router.push("/dashboard/sessoes/reunioes")
  }

  if (!r || !r.comissao) return <div className="p-6 text-sm text-gray-400">Carregando…</div>
  const q = busca.trim().toLowerCase()
  const lista = opcoes.filter(o => !q || `${o.tipo} ${o.numero}/${o.ano} ${o.texto}`.toLowerCase().includes(q)).slice(0, 40)
  const aberta = r.status === "agendada"
  return (
    <div className="p-6 max-w-4xl">
      <Link href="/dashboard/sessoes/reunioes" className="text-gray-400 hover:text-gray-600 text-sm">← Reuniões de comissão</Link>
      <div className="flex flex-wrap items-center gap-3 my-3">
        <h1 className="text-xl font-bold text-gray-800">{r.comissao.nome}</h1>
        <span className="text-sm text-gray-500">{new Date(r.data).toLocaleDateString("pt-BR", { timeZone: "UTC" })}{r.hora ? ` às ${r.hora}` : ""}{r.local ? ` · ${r.local}` : ""}</span>
        <select value={r.status} onChange={e => put({ status: e.target.value })} className="border border-gray-300 rounded px-2 py-1 text-xs">
          <option value="agendada">Agendada</option><option value="realizada">Realizada</option><option value="cancelada">Cancelada</option>
        </select>
        <button onClick={excluir} className="text-xs text-red-600 ml-auto">Excluir reunião</button>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden mb-4">
        <div className="px-5 py-2 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">Pauta</div>
        {r.itens.length === 0 && <p className="px-5 py-3 text-xs text-gray-400">Nenhuma matéria na pauta.</p>}
        {r.itens.map(i => (
          <div key={i.id} className="px-5 py-3 flex items-start gap-3 border-t border-gray-50">
            <span className="text-xs text-gray-400 w-5">{i.ordem}</span>
            <div className="flex-1 min-w-0"><p className="text-sm font-semibold">{i.tipo} {i.numero}/{i.ano}</p><p className="text-xs text-gray-600">{i.texto}</p></div>
            <select value={i.resultado ?? ""} onChange={e => resultado(i.id, e.target.value)} className="border border-gray-300 rounded px-2 py-1 text-xs">
              {RESULTADOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button onClick={() => tirar(i.id)} className="text-xs text-red-600">Tirar</button>
          </div>
        ))}
      </div>

      {aberta && (
        <div className="bg-white rounded-xl shadow-sm p-4">
          <div className="flex gap-2 mb-2">
            <select value={origem} onChange={e => setOrigem(e.target.value as any)} className="border border-gray-300 rounded px-2 py-1 text-sm">
              <option value="segov">Proposições</option><option value="requerimento">Requerimentos, moções e indicações</option>
            </select>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por número ou texto" className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm" />
          </div>
          <div className="max-h-56 overflow-y-auto border border-gray-200 rounded">
            {lista.map(o => (
              <label key={o.id} className="flex items-start gap-2 px-2 py-1.5 text-xs border-b border-gray-50 cursor-pointer">
                <input type="checkbox" checked={marcados.has(o.id)} onChange={e => { const n = new Set(marcados); e.target.checked ? n.add(o.id) : n.delete(o.id); setMarcados(n) }} />
                <span><b>{o.tipo} {o.numero}/{o.ano}</b> — {o.texto.slice(0, 140)}</span>
              </label>
            ))}
          </div>
          <button onClick={adicionar} disabled={marcados.size === 0} className="mt-2 bg-green-600 text-white px-3 py-1 rounded text-xs disabled:opacity-40">Pôr na pauta {marcados.size || ""}</button>
        </div>
      )}
    </div>
  )
}
