'use client'
import { useEffect, useState } from 'react'

/** Nomes ativos de uma tabela auxiliar de Configurações (ex.: 'aux_assunto_materia'). Lista vazia = recurso desligado. */
export function useOpcoesAuxiliares(tipo: string): string[] {
  const [nomes, setNomes] = useState<string[]>([])
  useEffect(() => {
    let vivo = true
    fetch(`/api/config-opcoes?tipo=${tipo}`).then(r => r.json()).then(r => {
      if (vivo && Array.isArray(r)) setNomes(r.map((o: { nome: string }) => o.nome))
    }).catch(() => {})
    return () => { vivo = false }
  }, [tipo])
  return nomes
}
