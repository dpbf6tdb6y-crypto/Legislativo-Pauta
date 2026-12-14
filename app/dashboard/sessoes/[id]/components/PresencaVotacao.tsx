"use client"
import { useCallback, useEffect, useState } from "react"

type Pres = { id: string; nome: string; status: string | null; justificativa: string }

/** Chamada dos vereadores da sessão. */
export function PainelPresenca({ sessaoId, aberta, onMudou }: { sessaoId: string; aberta: boolean; onMudou?: () => void }) {
  const [lista, setLista] = useState<Pres[]>([])
  const [mostrar, setMostrar] = useState(false)
  const [erro, setErro] = useState("")
  // motivos cadastrados em Configurações > Tabelas auxiliares; vazio = texto livre como antes
  const [motivos, setMotivos] = useState<string[]>([])
  useEffect(() => {
    fetch("/api/config-opcoes?tipo=aux_tipo_justificativa").then(r => r.json())
      .then(d => setMotivos(Array.isArray(d) ? d.map((o: { nome: string }) => o.nome) : [])).catch(() => {})
  }, [])

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/sessoes/${sessaoId}/presenca`).then(x => x.json())
    setLista(r.vereadores ?? [])
  }, [sessaoId])
  useEffect(() => { carregar() }, [carregar])

  function mudar(id: string, campo: "status" | "justificativa", valor: string) {
    setLista(l => l.map(v => v.id === id ? { ...v, [campo]: valor } : v))
  }
  function todos(status: string) { setLista(l => l.map(v => ({ ...v, status }))) }

  async function salvar() {
    setErro("")
    const presencas = lista.filter(v => v.status).map(v => ({ vereadorId: v.id, status: v.status, justificativa: v.justificativa }))
    const res = await fetch(`/api/sessoes/${sessaoId}/presenca`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ presencas }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível salvar")
    else onMudou?.()
    carregar()
  }

  const presentes = lista.filter(v => v.status === "presente").length
  const registrada = lista.some(v => v.status)
  return (
    <div className="bg-white rounded-xl shadow-sm mb-4 overflow-hidden">
      <button onClick={() => setMostrar(m => !m)} className="w-full px-5 py-3 flex items-center justify-between text-left">
        <span className="text-sm font-bold text-gray-700">Presença</span>
        <span className="text-xs text-gray-500">
          {registrada ? `${presentes} presente(s) de ${lista.length}` : "Não registrada"} {mostrar ? "▲" : "▼"}
        </span>
      </button>
      {mostrar && (
        <div className="px-5 pb-4">
          {aberta && (
            <div className="flex gap-2 mb-2">
              <button onClick={() => todos("presente")} className="text-xs text-blue-700 hover:underline">Marcar todos presentes</button>
              <button onClick={() => todos("ausente")} className="text-xs text-gray-500 hover:underline">Marcar todos ausentes</button>
            </div>
          )}
          {lista.map(v => (
            <div key={v.id} className="flex items-center gap-2 py-1 border-b border-gray-50 text-sm">
              <span className="flex-1">{v.nome}</span>
              {aberta ? (
                <>
                  <select value={v.status ?? ""} onChange={e => mudar(v.id, "status", e.target.value)} className="border border-gray-300 rounded px-2 py-0.5 text-xs">
                    <option value="">—</option><option value="presente">Presente</option>
                    <option value="ausente">Ausente</option><option value="justificado">Falta justificada</option>
                  </select>
                  {v.status === "justificado" && (
                    <>
                      <input value={v.justificativa} onChange={e => mudar(v.id, "justificativa", e.target.value)} placeholder="Justificativa"
                        list={motivos.length ? "motivos-justificativa" : undefined} className="border border-gray-300 rounded px-2 py-0.5 text-xs w-44" />
                      {motivos.length > 0 && <datalist id="motivos-justificativa">{motivos.map(m => <option key={m} value={m} />)}</datalist>}
                    </>
                  )}
                </>
              ) : <span className="text-xs text-gray-500">{v.status ?? "—"}</span>}
            </div>
          ))}
          {aberta && <button onClick={salvar} className="mt-3 bg-green-600 text-white px-3 py-1 rounded text-xs">Salvar presença</button>}
          {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
        </div>
      )}
    </div>
  )
}

type Votante = { id: string; nome: string; voto: string | null }
type Resumo = { sim: number; nao: number; abstencao: number }
const ROTULO: Record<string, string> = { aprovado: "Aprovado", reprovado: "Reprovado", empate: "Empate", sem_votos: "Sem votos" }

/** Votação nominal de um item da pauta. */
export function VotacaoNominal({ sessaoId, origem, refId, aberta, onResultado }: {
  sessaoId: string; origem: "proposicao" | "segov" | "requerimento"; refId: string; aberta: boolean
  /** só os itens do cadastro aceitam o resultado sugerido */
  onResultado?: (r: "aprovado" | "reprovado") => void
}) {
  const [aberto, setAberto] = useState(false)
  const [votantes, setVotantes] = useState<Votante[]>([])
  const [pl, setPl] = useState<Resumo | null>(null)
  const [resultado, setResultado] = useState("")
  const [erro, setErro] = useState("")
  // resultados com quórum cadastrados em Configurações; vazio = só o placar, como antes
  const [opcoes, setOpcoes] = useState<{ id: string; nome: string; codigo: string | null }[]>([])
  const [escolhido, setEscolhido] = useState<{ rotulo: string; contaComo: string | null } | null>(null)
  const [opcaoId, setOpcaoId] = useState("")
  const q = `origem=${origem}&refId=${refId}`

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/sessoes/${sessaoId}/votacao?${q}`).then(x => x.json())
    setVotantes(r.vereadores ?? []); setPl(r.placar ?? null); setResultado(r.resultado ?? "")
    setEscolhido(r.resultadoEscolhido ?? null)
    const ops = await fetch("/api/config-opcoes?tipo=aux_resultado_votacao").then(x => x.json()).catch(() => [])
    const lista = Array.isArray(ops) ? ops : []
    setOpcoes(lista)
    setOpcaoId(lista.find((o: { nome: string }) => o.nome === r.resultadoEscolhido?.rotulo)?.id ?? "")
  }, [sessaoId, q])
  useEffect(() => { if (aberto) carregar() }, [aberto, carregar])

  async function salvar() {
    setErro("")
    const votos = votantes.filter(v => v.voto).map(v => ({ vereadorId: v.id, voto: v.voto }))
    const res = await fetch(`/api/sessoes/${sessaoId}/votacao`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ origem, refId, votos, ...(opcoes.length ? { resultadoOpcaoId: opcaoId || null } : {}) }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || "Não foi possível salvar")
    carregar()
  }

  if (!aberto) {
    return <button onClick={() => setAberto(true)} className="text-xs text-blue-700 hover:underline">🗳️ Votação nominal</button>
  }
  return (
    <div className="mt-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
        {votantes.map(v => (
          <div key={v.id} className="flex items-center gap-2 py-0.5 text-xs">
            <span className="flex-1">{v.nome}</span>
            {aberta ? (
              <select value={v.voto ?? ""} onChange={e => setVotantes(l => l.map(x => x.id === v.id ? { ...x, voto: e.target.value || null } : x))}
                className="border border-gray-300 rounded px-1 py-0.5">
                <option value="">—</option><option value="sim">Sim</option><option value="nao">Não</option><option value="abstencao">Abstenção</option>
              </select>
            ) : <span>{v.voto ?? "—"}</span>}
          </div>
        ))}
        {votantes.length === 0 && <p className="text-xs text-gray-400">Nenhum vereador presente. Registre a presença antes.</p>}
      </div>
      {pl && <p className="text-xs mt-2"><b>Placar:</b> {pl.sim} sim · {pl.nao} não · {pl.abstencao} abstenção(ões) — {ROTULO[resultado] ?? ""} <span className="text-gray-400">(maioria simples)</span></p>}
      {opcoes.length > 0 && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          <span className="font-semibold">Resultado:</span>
          {aberta ? (
            <select value={opcaoId} onChange={e => setOpcaoId(e.target.value)} className="border border-gray-300 rounded px-2 py-0.5 max-w-xs">
              <option value="">Sem resultado escolhido</option>
              {opcoes.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
          ) : <span>{escolhido?.rotulo ?? "—"}</span>}
          {aberta && !opcaoId && escolhido && <span className="text-gray-400">(registrado: {escolhido.rotulo})</span>}
        </div>
      )}
      <div className="flex gap-3 mt-2 items-center">
        {aberta && <button onClick={salvar} className="bg-green-600 text-white px-3 py-1 rounded text-xs">Salvar votos</button>}
        {aberta && onResultado && (() => {
          // o resultado escolhido (com quórum) manda; sem ele, vale a maioria simples dos votos
          const sugerido = escolhido?.contaComo === "aprovado" || escolhido?.contaComo === "reprovado" ? escolhido.contaComo
            : (resultado === "aprovado" || resultado === "reprovado" ? resultado : null)
          return sugerido ? (
            <button onClick={() => onResultado(sugerido as "aprovado" | "reprovado")} className="text-xs text-blue-700 hover:underline">
              Usar como resultado do item ({sugerido})
            </button>
          ) : null
        })()}
        <button onClick={() => setAberto(false)} className="text-xs text-gray-500">Fechar</button>
      </div>
      {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
    </div>
  )
}
