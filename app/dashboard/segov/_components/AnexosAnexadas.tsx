'use client'
import { useCallback, useEffect, useState } from 'react'

type Anexo = { id: string; tipo: string; nome: string; bytes: number; enviadoPor: string; enviadoEm: string }
type Materia = { id: string; vinculoId: string; tipo: string; numero: string; ano: number; ementa: string }
type Opcao = { id: string; tipo: string; numero: string; ano: number; ementa: string }

const kb = (b: number) => `${Math.max(1, Math.round(b / 1024))} KB`

/** Texto original (PDF), documentos acessórios e matérias anexadas de uma proposição. Cada ação grava na hora. */
export default function AnexosAnexadas({ segovId, inputClass }: { segovId: string; inputClass: string }) {
  const [anexos, setAnexos] = useState<Anexo[]>([])
  const [anexadas, setAnexadas] = useState<Materia[]>([])
  const [principal, setPrincipal] = useState<Materia | null>(null)
  const [opcoes, setOpcoes] = useState<Opcao[]>([])
  const [busca, setBusca] = useState('')
  const [escolhida, setEscolhida] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const [a, v] = await Promise.all([
      fetch(`/api/segov/${segovId}/anexos`).then(r => r.json()),
      fetch(`/api/segov/${segovId}/anexadas`).then(r => r.json()),
    ])
    setAnexos(Array.isArray(a) ? a : [])
    setAnexadas(v.anexadas ?? [])
    setPrincipal(v.principal ?? null)
  }, [segovId])
  useEffect(() => { carregar() }, [carregar])

  async function enviar(tipo: 'texto_original' | 'acessorio', arquivo: File | undefined) {
    if (!arquivo) return
    setErro(''); setEnviando(true)
    const fd = new FormData()
    fd.append('arquivo', arquivo); fd.append('tipo', tipo)
    const res = await fetch(`/api/segov/${segovId}/anexos`, { method: 'POST', body: fd })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível enviar')
    setEnviando(false); carregar()
  }
  async function retirar(id: string) {
    if (!confirm('Retirar este arquivo? Ele deixa de aparecer, mas continua guardado no servidor.')) return
    await fetch(`/api/segov/${segovId}/anexos/${id}`, { method: 'DELETE' })
    carregar()
  }
  async function abrirBusca() {
    if (opcoes.length) return
    const r = await fetch('/api/segov').then(x => x.json())
    setOpcoes((Array.isArray(r) ? r : []).map((d: any) => ({ id: d.id, tipo: d.tipo, numero: d.numero, ano: d.ano, ementa: d.ementa })))
  }
  async function anexar() {
    setErro('')
    const res = await fetch(`/api/segov/${segovId}/anexadas`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ anexadaId: escolhida }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível anexar')
    else setEscolhida('')
    carregar()
  }
  async function desanexar(vid: string) {
    await fetch(`/api/segov/${segovId}/anexadas/${vid}`, { method: 'DELETE' })
    carregar()
  }

  const texto = anexos.find(a => a.tipo === 'texto_original')
  const acessorios = anexos.filter(a => a.tipo === 'acessorio')
  const q = busca.trim().toLowerCase()
  const lista = opcoes.filter(o => o.id !== segovId && (!q || `${o.tipo} ${o.numero}/${o.ano} ${o.ementa}`.toLowerCase().includes(q))).slice(0, 30)
  const label = 'block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1'
  const linha = (a: Anexo) => (
    <li key={a.id} className="text-sm flex flex-wrap items-center gap-2">
      <a href={`/api/segov/${segovId}/anexos/${a.id}`} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">{a.nome}</a>
      <span className="text-xs text-gray-400">{kb(a.bytes)} · {a.enviadoPor} · {new Date(a.enviadoEm).toLocaleDateString('pt-BR')}</span>
      <button type="button" className="text-xs text-red-600" onClick={() => retirar(a.id)}>retirar</button>
    </li>
  )

  return (
    <div className="border-t border-gray-100 pt-5 space-y-5">
      <div>
        <p className={label}>Texto original (PDF)</p>
        {texto ? <ul className="mb-2">{linha(texto)}</ul> : <p className="text-xs text-gray-400 mb-2">Nenhum texto enviado.</p>}
        <input type="file" accept="application/pdf" disabled={enviando} onChange={e => { enviar('texto_original', e.target.files?.[0]); e.target.value = '' }} className="text-xs" />
        {texto && <span className="text-xs text-gray-400 ml-2">Enviar outro substitui este.</span>}
      </div>

      <div>
        <p className={label}>Documentos acessórios (PDF)</p>
        {acessorios.length === 0 && <p className="text-xs text-gray-400 mb-2">Nenhum documento acessório.</p>}
        <ul className="space-y-1 mb-2">{acessorios.map(linha)}</ul>
        <input type="file" accept="application/pdf" disabled={enviando} onChange={e => { enviar('acessorio', e.target.files?.[0]); e.target.value = '' }} className="text-xs" />
      </div>

      <div>
        <p className={label}>Matérias anexadas</p>
        {principal && (
          <p className="text-sm mb-2">Esta matéria está anexada a <b>{principal.tipo} {principal.numero}/{principal.ano}</b>.{' '}
            <button type="button" className="text-xs text-red-600" onClick={() => desanexar(principal.vinculoId)}>desfazer</button></p>
        )}
        {anexadas.length === 0 && !principal && <p className="text-xs text-gray-400 mb-2">Nenhuma matéria anexada.</p>}
        <ul className="space-y-1 mb-2">
          {anexadas.map(m => (
            <li key={m.vinculoId} className="text-sm flex flex-wrap items-center gap-2">
              <b>{m.tipo} {m.numero}/{m.ano}</b><span className="text-gray-500 text-xs">{m.ementa.slice(0, 100)}</span>
              <button type="button" className="text-xs text-red-600" onClick={() => desanexar(m.vinculoId)}>desanexar</button>
            </li>
          ))}
        </ul>
        {!principal && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={busca} onFocus={abrirBusca} onChange={e => setBusca(e.target.value)} placeholder="Buscar matéria por número ou texto" className={inputClass} />
            <select value={escolhida} onFocus={abrirBusca} onChange={e => setEscolhida(e.target.value)} className={inputClass}>
              <option value="">Escolha a matéria…</option>
              {lista.map(o => <option key={o.id} value={o.id}>{o.tipo} {o.numero}/{o.ano} — {o.ementa.slice(0, 60)}</option>)}
            </select>
            <button type="button" disabled={!escolhida} onClick={anexar} className="rounded-lg bg-green-600 text-white text-sm disabled:opacity-40">Anexar</button>
          </div>
        )}
      </div>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}
