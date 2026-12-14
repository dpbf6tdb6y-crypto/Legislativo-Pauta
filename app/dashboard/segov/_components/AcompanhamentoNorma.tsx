'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { tiposNormaDisponiveis, tipoNormaDaProposicao } from '@/lib/norma-juridica'
import { useOpcoesAuxiliares } from './useOpcoesAuxiliares'

type Inscrito = { id: string; email: string; venceEm: string }
type Norma = { id: string; tipo: string; numero: number; ano: number; ementa: string }

/** Avisos por e-mail e norma gerada de uma proposição. Cada ação grava na hora. */
export default function AcompanhamentoNorma({ segovId, tipoProposicao, ementa, inputClass }: {
  segovId: string; tipoProposicao: string; ementa: string; inputClass: string
}) {
  const [inscritos, setInscritos] = useState<Inscrito[]>([])
  const [normas, setNormas] = useState<Norma[]>([])
  const [email, setEmail] = useState('')
  const [erro, setErro] = useState('')
  const [abrirNorma, setAbrirNorma] = useState(false)
  const hoje = new Date().toISOString().slice(0, 10)
  const tiposExtras = useOpcoesAuxiliares('aux_tipo_norma')
  const assuntos = useOpcoesAuxiliares('aux_assunto_norma')
  const [assuntoNorma, setAssuntoNorma] = useState('')
  const [nf, setNf] = useState<{ tipo: string; numero: string; data: string; dataPublicacao: string }>({ tipo: tipoNormaDaProposicao(tipoProposicao) ?? 'Lei Ordinária', numero: '', data: hoje, dataPublicacao: '' })

  const carregar = useCallback(async () => {
    const [a, n] = await Promise.all([
      fetch(`/api/segov/${segovId}/acompanhamento`).then(r => r.json()),
      fetch(`/api/normas?segovId=${segovId}`).then(r => r.json()),
    ])
    setInscritos(Array.isArray(a) ? a : []); setNormas(Array.isArray(n) ? n : [])
  }, [segovId])
  useEffect(() => { carregar() }, [carregar])

  async function sugerir(tipo: string, data: string) {
    const ano = new Date(data).getFullYear()
    const r = await fetch(`/api/normas?sugerir=${encodeURIComponent(tipo)}&ano=${ano}`).then(x => x.json())
    setNf(f => ({ ...f, tipo, data, numero: String(r.sugestao ?? '') }))
  }
  async function inscrever() {
    setErro('')
    const res = await fetch(`/api/segov/${segovId}/acompanhamento`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível cadastrar')
    else setEmail('')
    carregar()
  }
  async function tirar(id: string) {
    await fetch(`/api/segov/${segovId}/acompanhamento/${id}`, { method: 'DELETE' }); carregar()
  }
  async function renovarPrazo(id: string) {
    setErro('')
    const res = await fetch(`/api/segov/${segovId}/acompanhamento/${id}`, { method: 'PATCH' })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível renovar')
    carregar()
  }
  async function gerar() {
    setErro('')
    const res = await fetch('/api/normas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...nf, assunto: assuntoNorma, ano: new Date(nf.data).getFullYear(), ementa, segovId }),
    })
    if (!res.ok) setErro((await res.json().catch(() => ({}))).error || 'Não foi possível gerar')
    else setAbrirNorma(false)
    carregar()
  }

  const label = 'block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1'
  return (
    <div className="border-t border-gray-100 pt-5 space-y-5">
      <div>
        <p className={label}>Avisos por e-mail</p>
        <p className="text-xs text-gray-400 mb-2">Quem está na lista recebe um e-mail quando a situação desta proposição mudar. O e-mail é guardado por 12 meses; 30 dias antes, os administradores são avisados e podem renovar por mais 12 meses.</p>
        <ul className="mb-2 space-y-1">
          {inscritos.map(i => (
            <li key={i.id} className="text-sm flex flex-wrap gap-2 items-center">{i.email}
              <span className="text-xs text-gray-400">guardado até {new Date(i.venceEm).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</span>
              <button type="button" className="text-xs text-blue-700" onClick={() => renovarPrazo(i.id)}>renovar 12 meses</button>
              <button type="button" className="text-xs text-red-600" onClick={() => tirar(i.id)}>tirar</button></li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="e-mail de quem vai acompanhar" className={inputClass} />
          <button type="button" disabled={!email} onClick={inscrever} className="px-3 rounded-lg bg-green-600 text-white text-sm disabled:opacity-40">Cadastrar</button>
        </div>
      </div>

      <div>
        <p className={label}>Norma gerada</p>
        {normas.map(n => (
          <p key={n.id} className="text-sm mb-1"><b>{n.tipo} nº {n.numero}/{n.ano}</b> <Link href="/dashboard/segov/normas" className="text-xs text-blue-700 ml-2">ver normas</Link></p>
        ))}
        {normas.length === 0 && !abrirNorma && (
          <button type="button" onClick={() => { setAbrirNorma(true); sugerir(nf.tipo, nf.data) }} className="text-sm text-blue-700 hover:underline">
            Gerar norma a partir desta proposição
          </button>
        )}
        {abrirNorma && (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
            <select value={nf.tipo} onChange={e => sugerir(e.target.value, nf.data)} className={inputClass}>
              {tiposNormaDisponiveis(tiposExtras).map(t => <option key={t}>{t}</option>)}
            </select>
            <input type="number" min={1} value={nf.numero} onChange={e => setNf({ ...nf, numero: e.target.value })} className={inputClass} title="Número (sugerido, confira)" />
            <input type="date" value={nf.data} onChange={e => sugerir(nf.tipo, e.target.value)} className={inputClass} title="Data da norma" />
            {assuntos.length > 0 && (
              <select value={assuntoNorma} onChange={e => setAssuntoNorma(e.target.value)} className={inputClass} title="Assunto da norma">
                <option value="">Assunto (opcional)…</option>{assuntos.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            )}
            <input type="date" value={nf.dataPublicacao} onChange={e => setNf({ ...nf, dataPublicacao: e.target.value })} className={inputClass} title="Data de publicação (opcional)" />
            <button type="button" onClick={gerar} disabled={!nf.numero} className="rounded-lg bg-green-600 text-white text-sm py-2 disabled:opacity-40">Gerar</button>
          </div>
        )}
        {abrirNorma && <p className="text-xs text-gray-400 mt-1">O número é só uma sugestão (maior do ano mais um). Confira antes de gerar.</p>}
      </div>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
    </div>
  )
}
