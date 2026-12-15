'use client'
import { useCallback, useEffect, useState } from 'react'
import { TABELAS_AUXILIARES, tabelaAuxiliar } from '@/lib/tabelas-auxiliares'

type Opcao = { id: string; nome: string; codigo: string | null; descricao2: string | null; ativo: boolean; ordem: number }

const inp = 'border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-800/30'

/** Listas de apoio do SEGOV. Começam vazias: a Câmara cadastra o que quiser. */
export default function TabelasAuxiliares() {
  const [tipo, setTipo] = useState(TABELAS_AUXILIARES[0].tipo)
  const t = tabelaAuxiliar(tipo)!
  const [itens, setItens] = useState<Opcao[]>([])
  const [nome, setNome] = useState('')
  const [codigo, setCodigo] = useState('')
  const [d2, setD2] = useState('')
  const [erro, setErro] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [edit, setEdit] = useState({ nome: '', codigo: '', d2: '' })

  const carregar = useCallback(async () => {
    const r = await fetch(`/api/config-opcoes?tipo=${tipo}&incluirInativos=1`).then(x => x.json())
    setItens(Array.isArray(r) ? r : [])
  }, [tipo])
  useEffect(() => { setNome(''); setCodigo(''); setD2(''); setErro(''); setEditId(null); carregar() }, [carregar])

  async function chamar(url: string, metodo: string, corpo?: object) {
    setErro('')
    const res = await fetch(url, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
    if (!res.ok) { setErro((await res.json().catch(() => ({}))).error || 'Não foi possível salvar'); return false }
    return true
  }
  async function adicionar() {
    if (await chamar('/api/config-opcoes', 'POST', { tipo, nome, codigo: codigo || null, descricao2: d2 || null })) { setNome(''); setCodigo(''); setD2('') }
    carregar()
  }
  async function salvar(id: string) {
    if (await chamar(`/api/config-opcoes/${id}`, 'PATCH', { nome: edit.nome, codigo: edit.codigo || null, descricao2: edit.d2 || null })) setEditId(null)
    carregar()
  }
  async function alternar(o: Opcao) { await chamar(`/api/config-opcoes/${o.id}`, 'PATCH', { ativo: !o.ativo }); carregar() }
  async function excluir(o: Opcao) {
    if (!confirm(`Excluir "${o.nome}"? Para só esconder, use Inativo.`)) return
    await chamar(`/api/config-opcoes/${o.id}`, 'DELETE'); carregar()
  }
  async function mover(i: number, dir: -1 | 1) {
    const a = itens[i], b = itens[i + dir]
    if (!a || !b) return
    // reescreve a ordem de toda a lista para ficar contínua, trocando só os dois vizinhos
    const nova = itens.map(o => o.id).map((id, idx) => (idx === i ? itens[i + dir].id : idx === i + dir ? a.id : id))
    await Promise.all(nova.map((id, idx) => fetch(`/api/config-opcoes/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ordem: idx }) })))
    carregar()
  }

  const campoCodigo = (valor: string, set: (v: string) => void) => t.codigoOpcoes ? (
    <select value={valor} onChange={e => set(e.target.value)} className={inp} title={t.codigoRotulo}>
      <option value="">{t.codigoRotulo}…</option>
      {t.codigoOpcoes.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
    </select>
  ) : (
    <input value={valor} onChange={e => set(e.target.value)} placeholder={t.codigoRotulo} className={`${inp} w-32`} />
  )

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Tabela</label>
        <select value={tipo} onChange={e => setTipo(e.target.value)} className={`${inp} w-full`}>
          {TABELAS_AUXILIARES.map(x => <option key={x.tipo} value={x.tipo}>{x.rotulo}</option>)}
        </select>
        <p className="text-xs text-gray-500 mt-2">{t.ajuda} A lista começa vazia e é só da Câmara: nada vem de outros sistemas.</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Adicionar em {t.rotulo.toLowerCase()}</p>
        <div className="flex flex-wrap gap-2">
          <input value={nome} onChange={e => setNome(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), adicionar())}
            placeholder="Nome" className={`${inp} flex-1 min-w-[12rem]`} />
          {t.codigoRotulo && campoCodigo(codigo, setCodigo)}
          {t.descricao2Rotulo && <input value={d2} onChange={e => setD2(e.target.value)} placeholder={t.descricao2Rotulo} className={`${inp} flex-1 min-w-[12rem]`} />}
          <button onClick={adicionar} disabled={!nome.trim()} className="px-5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50" style={{ background: '#8B0000' }}>Adicionar</button>
        </div>
        {erro && <p className="text-xs text-red-600 mt-2">{erro}</p>}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {itens.length === 0 ? <p className="text-center text-gray-400 py-10 text-sm">Nenhum item cadastrado.</p> : (
          <ul className="divide-y divide-gray-100">
            {itens.map((o, i) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                {editId === o.id ? (
                  <>
                    <input autoFocus value={edit.nome} onChange={e => setEdit({ ...edit, nome: e.target.value })} className={`${inp} flex-1 min-w-[10rem]`} />
                    {t.codigoRotulo && campoCodigo(edit.codigo, v => setEdit({ ...edit, codigo: v }))}
                    {t.descricao2Rotulo && <input value={edit.d2} onChange={e => setEdit({ ...edit, d2: e.target.value })} placeholder={t.descricao2Rotulo} className={`${inp} flex-1 min-w-[10rem]`} />}
                    <button onClick={() => salvar(o.id)} className="text-xs font-semibold text-green-700 px-2 py-1 rounded border border-green-200 bg-green-50">Salvar</button>
                    <button onClick={() => setEditId(null)} className="text-xs font-semibold text-gray-500 px-2 py-1 rounded border border-gray-200">Cancelar</button>
                  </>
                ) : (
                  <>
                    <span className={`flex-1 text-sm ${o.ativo ? 'text-gray-800' : 'text-gray-400 line-through'}`}>
                      {o.nome}
                      {o.codigo && <span className="ml-2 text-xs text-gray-400">({t.codigoOpcoes?.find(c => c.valor === o.codigo)?.rotulo ?? o.codigo})</span>}
                      {o.descricao2 && <span className="ml-2 text-xs text-gray-400">/ {o.descricao2}</span>}
                    </span>
                    <button onClick={() => mover(i, -1)} disabled={i === 0} className="text-xs text-gray-400 disabled:opacity-30" title="Subir">▲</button>
                    <button onClick={() => mover(i, 1)} disabled={i === itens.length - 1} className="text-xs text-gray-400 disabled:opacity-30" title="Descer">▼</button>
                    <button onClick={() => alternar(o)} className={`text-xs px-2 py-0.5 rounded border font-medium ${o.ativo ? 'border-green-200 text-green-700 bg-green-50' : 'border-gray-200 text-gray-400 bg-gray-50'}`}>{o.ativo ? 'Ativo' : 'Inativo'}</button>
                    <button onClick={() => { setEditId(o.id); setEdit({ nome: o.nome, codigo: o.codigo ?? '', d2: o.descricao2 ?? '' }) }} className="text-xs text-blue-600">Editar</button>
                    <button onClick={() => excluir(o)} className="text-xs text-red-600">Excluir</button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
