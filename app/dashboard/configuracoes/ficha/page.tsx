"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePermissao } from "@/lib/usePermissao"
import { CAMPOS_FICHA } from "@/lib/ficha-casa"

export default function FichaCasaPage() {
  const pode = usePermissao("podeGerenciarVereadores")
  const [f, setF] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState("")
  useEffect(() => { fetch("/api/ficha-casa").then(r => r.json()).then(setF).catch(() => {}) }, [])

  async function salvar() {
    setMsg("")
    const res = await fetch("/api/ficha-casa", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) })
    setMsg(res.ok ? "Ficha salva." : "Não foi possível salvar.")
  }
  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center gap-3 mb-4">
        <Link href="/dashboard/configuracoes" className="text-gray-400 hover:text-gray-600 text-sm">← Configurações</Link>
        <h1 className="text-2xl font-bold text-gray-800">Ficha da Casa</h1>
      </div>
      <p className="text-xs text-gray-400 mb-3">Dados institucionais da Câmara. Não informe dados pessoais de parlamentares ou servidores.</p>
      <div className="bg-white rounded-xl shadow-sm p-4 space-y-3">
        {CAMPOS_FICHA.map(c => (
          <label key={c.chave} className="block text-sm text-gray-700">
            {c.rotulo}
            <input value={f[c.chave] ?? ""} disabled={!pode} onChange={e => setF({ ...f, [c.chave]: e.target.value })} className="mt-1 w-full border border-gray-300 rounded px-3 py-2 text-sm disabled:bg-gray-50" />
          </label>
        ))}
        {pode && <button onClick={salvar} className="rounded bg-green-600 text-white text-sm px-4 py-2">Salvar</button>}
        {msg && <p className="text-xs text-gray-600">{msg}</p>}
      </div>
    </div>
  )
}
