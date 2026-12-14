'use client'
import { useEffect, useState } from 'react'
import { useOpcoesAuxiliares } from './useOpcoesAuxiliares'

/** Assunto da proposição, escolhido na tabela auxiliar. Some enquanto a tabela estiver vazia. Grava na hora. */
export default function AssuntoSegov({ segovId, inputClass }: { segovId: string; inputClass: string }) {
  const opcoes = useOpcoesAuxiliares('aux_assunto_materia')
  const [assunto, setAssunto] = useState('')
  const [erro, setErro] = useState('')
  useEffect(() => {
    fetch(`/api/segov/${segovId}/classificacao`).then(r => r.json()).then(r => setAssunto(r?.assunto ?? '')).catch(() => {})
  }, [segovId])

  if (opcoes.length === 0 && !assunto) return null
  const lista = assunto && !opcoes.includes(assunto) ? [assunto, ...opcoes] : opcoes

  async function salvar(v: string) {
    setErro(''); setAssunto(v)
    const res = await fetch(`/api/segov/${segovId}/classificacao`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assunto: v }),
    })
    if (!res.ok) setErro('Não foi possível salvar o assunto')
  }

  return (
    <div className="border-t border-gray-100 pt-5">
      <p className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Assunto</p>
      <select value={assunto} onChange={e => salvar(e.target.value)} className={inputClass}>
        <option value="">Sem assunto</option>
        {lista.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      {erro && <p className="text-xs text-red-600 mt-1">{erro}</p>}
    </div>
  )
}
