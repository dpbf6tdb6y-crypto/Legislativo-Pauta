'use client'
import { useCallback, useEffect, useState } from 'react'
import { useOpcoesAuxiliares } from './useOpcoesAuxiliares'

type Pessoa = { id: string; nome: string }
type Autoria = { id: string; vereadorId: string; principal: boolean; tipoAutor: string | null; vereador: Pessoa }
type Relatoria = { id: string; comissao: string; designadoEm: string; destituidoEm: string | null; motivoFim: string | null; vereador: Pessoa }

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '')

/** Coautoria e relatoria de uma proposição do cadastro. Cada ação grava na hora. */
export default function AutoriaRelatoria({ segovId, vereadores, comissoes, inputClass }: {
  segovId: string
  vereadores: Pessoa[]
  comissoes: string[]
  inputClass: string
}) {
  const [autores, setAutores] = useState<Autoria[]>([])
  const [relatores, setRelatores] = useState<Relatoria[]>([])
  const [novoAutor, setNovoAutor] = useState('')
  const [relator, setRelator] = useState('')
  const [comissao, setComissao] = useState('')
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10))
  const [erro, setErro] = useState('')
  const tiposAutor = useOpcoesAuxiliares('aux_tipo_autor')
  const motivosFim = useOpcoesAuxiliares('aux_fim_relatoria')
  const [encerrando, setEncerrando] = useState<string | null>(null)
  const [motivoFim, setMotivoFim] = useState('')

  const carregar = useCallback(async () => {
    const [a, r] = await Promise.all([
      fetch(`/api/segov/${segovId}/autoria`).then(x => x.json()),
      fetch(`/api/segov/${segovId}/relatoria`).then(x => x.json()),
    ])
    setAutores(Array.isArray(a) ? a : [])
    setRelatores(Array.isArray(r) ? r : [])
  }, [segovId])
  useEffect(() => { carregar() }, [carregar])

  async function salvarAutores(ids: string[], principalId?: string) {
    setErro('')
    const res = await fetch(`/api/segov/${segovId}/autoria`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vereadorIds: ids, principalId }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível salvar')
    carregar()
  }
  async function designar() {
    setErro('')
    const res = await fetch(`/api/segov/${segovId}/relatoria`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vereadorId: relator, comissao, designadoEm: data }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível designar')
    else { setRelator('') }
    carregar()
  }
  async function definirTipoAutor(aid: string, tipoAutor: string) {
    await fetch(`/api/segov/${segovId}/autoria/${aid}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipoAutor }),
    })
    carregar()
  }
  async function destituir(rid: string, escolhido?: string) {
    // com a tabela "Tipos de fim de relatoria" preenchida o motivo é escolhido nela; sem ela, continua o campo livre
    const motivo = escolhido ?? (motivosFim.length ? '' : prompt('Motivo do fim da relatoria (opcional):') ?? '')
    setEncerrando(null); setMotivoFim('')
    await fetch(`/api/segov/${segovId}/relatoria/${rid}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivoFim: motivo }),
    })
    carregar()
  }
  async function apagar(rid: string) {
    if (!confirm('Apagar este registro de relatoria?')) return
    await fetch(`/api/segov/${segovId}/relatoria/${rid}`, { method: 'DELETE' })
    carregar()
  }

  const ids = autores.map(a => a.vereadorId)
  const principal = autores.find(a => a.principal)?.vereadorId
  const label = 'block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1'

  return (
    <div className="border-t border-gray-100 pt-5 space-y-5">
      <div>
        <p className={label}>Autoria (coautores)</p>
        <div className="flex flex-wrap gap-2 mb-2">
          {autores.length === 0 && <span className="text-xs text-gray-400">Nenhum coautor cadastrado.</span>}
          {autores.map(a => (
            <span key={a.id} className="inline-flex items-center gap-1 bg-gray-100 rounded-full px-3 py-1 text-xs">
              {a.vereador.nome}{a.principal && <b className="text-green-700"> · principal</b>}
              {tiposAutor.length > 0 && (
                <select value={a.tipoAutor ?? ''} onChange={e => definirTipoAutor(a.id, e.target.value)} className="text-xs bg-transparent border-0 p-0" title="Tipo de autor">
                  <option value="">tipo…</option>
                  {a.tipoAutor && !tiposAutor.includes(a.tipoAutor) && <option value={a.tipoAutor}>{a.tipoAutor}</option>}
                  {tiposAutor.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              )}
              {!a.principal && <button type="button" className="text-blue-700 ml-1" onClick={() => salvarAutores(ids, a.vereadorId)}>tornar principal</button>}
              <button type="button" className="text-red-600 ml-1" onClick={() => salvarAutores(ids.filter(i => i !== a.vereadorId), principal)}>×</button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <select value={novoAutor} onChange={e => setNovoAutor(e.target.value)} className={inputClass}>
            <option value="">Adicionar autor…</option>
            {vereadores.filter(v => !ids.includes(v.id)).map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </select>
          <button type="button" disabled={!novoAutor} onClick={() => { salvarAutores([...ids, novoAutor], principal); setNovoAutor('') }}
            className="px-3 rounded-lg bg-green-600 text-white text-sm disabled:opacity-40">Adicionar</button>
        </div>
      </div>

      <div>
        <p className={label}>Relatoria</p>
        {relatores.length === 0 && <p className="text-xs text-gray-400 mb-2">Nenhum relator designado.</p>}
        <ul className="space-y-1 mb-3">
          {relatores.map(r => (
            <li key={r.id} className="text-sm flex flex-wrap items-center gap-2">
              <b>{r.vereador.nome}</b> <span className="text-gray-500">— {r.comissao}</span>
              <span className="text-xs text-gray-400">desde {fmt(r.designadoEm)}{r.destituidoEm ? ` até ${fmt(r.destituidoEm)}${r.motivoFim ? ` (${r.motivoFim})` : ''}` : ''}</span>
              {!r.destituidoEm && encerrando !== r.id && <button type="button" className="text-xs text-orange-700" onClick={() => (motivosFim.length ? setEncerrando(r.id) : destituir(r.id))}>encerrar</button>}
              {encerrando === r.id && (
                <span className="inline-flex items-center gap-1">
                  <select value={motivoFim} onChange={e => setMotivoFim(e.target.value)} className="text-xs border rounded px-1">
                    <option value="">Motivo…</option>
                    {motivosFim.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                  <button type="button" className="text-xs text-orange-700" onClick={() => destituir(r.id, motivoFim)}>confirmar</button>
                  <button type="button" className="text-xs text-gray-500" onClick={() => setEncerrando(null)}>cancelar</button>
                </span>
              )}
              <button type="button" className="text-xs text-red-600" onClick={() => apagar(r.id)}>apagar</button>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select value={relator} onChange={e => setRelator(e.target.value)} className={inputClass}>
            <option value="">Relator…</option>
            {vereadores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </select>
          <select value={comissao} onChange={e => setComissao(e.target.value)} className={inputClass}>
            <option value="">Comissão…</option>
            {comissoes.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <input type="date" value={data} onChange={e => setData(e.target.value)} className={inputClass} />
          <button type="button" disabled={!relator || !comissao} onClick={designar}
            className="rounded-lg bg-green-600 text-white text-sm disabled:opacity-40">Designar</button>
        </div>
      </div>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}
