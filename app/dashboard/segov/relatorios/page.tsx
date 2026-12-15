"use client"
import { useEffect, useState } from "react"
import Link from "next/link"

const RELATORIOS = [
  { chave: "por-autor", nome: "Proposições por autor", ano: true },
  { chave: "por-status", nome: "Proposições por status", ano: true },
  { chave: "presenca", nome: "Presença nas sessões", ano: true },
  { chave: "votos", nome: "Votos nominais por vereador", ano: true },
  { chave: "inconsistencias", nome: "Inconsistências de dados", ano: false },
]

export default function RelatoriosPage() {
  const [chave, setChave] = useState(RELATORIOS[0].chave)
  const [ano, setAno] = useState(String(new Date().getFullYear()))
  const [linhas, setLinhas] = useState<any[]>([])
  const [carregando, setCarregando] = useState(false)
  const atual = RELATORIOS.find(r => r.chave === chave)!

  useEffect(() => {
    setCarregando(true)
    const q = new URLSearchParams({ tipo: chave }); if (atual.ano && ano) q.set("ano", ano)
    fetch(`/api/relatorios/legislativo?${q}`).then(r => r.json()).then(r => setLinhas(Array.isArray(r) ? r : [])).finally(() => setCarregando(false))
  }, [chave, ano])

  const colunas = linhas[0] ? Object.keys(linhas[0]).filter(c => c !== "link") : []
  function baixarCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const csv = [colunas.map(esc).join(";"), ...linhas.map(l => colunas.map(c => esc(l[c])).join(";"))].join("\n")
    const a = document.createElement("a")
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }))
    a.download = `${chave}.csv`; a.click()
  }

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/segov" className="text-gray-400 hover:text-gray-600 text-sm">← Proposições</Link>
        <h1 className="text-2xl font-bold text-gray-800">Relatórios do legislativo</h1>
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        <select value={chave} onChange={e => setChave(e.target.value)} className="border border-gray-300 rounded px-3 py-2 text-sm">
          {RELATORIOS.map(r => <option key={r.chave} value={r.chave}>{r.nome}</option>)}
        </select>
        {atual.ano && <input value={ano} onChange={e => setAno(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Ano (vazio = todos)" className="border border-gray-300 rounded px-3 py-2 text-sm w-44" />}
        {linhas.length > 0 && <button onClick={baixarCsv} className="text-sm text-blue-700 px-2">Baixar CSV</button>}
      </div>
      {carregando ? <p className="text-sm text-gray-400">Carregando…</p> : linhas.length === 0 ? (
        <p className="text-sm text-gray-400">{chave === "inconsistencias" ? "Nenhuma inconsistência encontrada." : "Sem dados para este relatório."}</p>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500 uppercase">{colunas.map(c => <th key={c} className="px-4 py-2">{c}</th>)}{linhas[0].link && <th />}</tr></thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i} className="border-t border-gray-100">
                  {colunas.map(c => <td key={c} className="px-4 py-2">{String(l[c])}</td>)}
                  {l.link && <td className="px-4 py-2"><Link href={l.link} className="text-xs text-blue-700">abrir</Link></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
