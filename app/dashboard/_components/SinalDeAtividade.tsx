'use client';
// Registro de acessos: enquanto a aba está aberta e visível, avisa o servidor que a pessoa continua no sistema.
// Não envia nada do que é digitado ou mostrado na tela. Falha silenciosa.
import { useEffect } from 'react';
import { SINAL_MS } from '@/lib/registroAcessos/regras';

export default function SinalDeAtividade() {
  useEffect(() => {
    const enviar = () => {
      fetch('/api/acesso', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sinal: true }), keepalive: true,
      }).catch(() => {});
    };
    const relogio = setInterval(() => { if (document.visibilityState === 'visible') enviar(); }, SINAL_MS);
    // ao voltar para a aba e no momento em que ela é escondida ou fechada: a saída fica mais exata
    document.addEventListener('visibilitychange', enviar);
    return () => {
      clearInterval(relogio);
      document.removeEventListener('visibilitychange', enviar);
    };
  }, []);
  return null;
}
