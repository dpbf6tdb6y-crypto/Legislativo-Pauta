'use client';
// O protótipo roda isolado e não consegue guardar nada no navegador. Esta página guarda por ele se o menu está solto.
import { useEffect } from 'react';

const CHAVE = 'segov_menu_governanca_solto';

export default function GuardaMenu() {
  useEffect(() => {
    const quadro = () => document.querySelector<HTMLIFrameElement>('iframe[data-prototipo]')?.contentWindow ?? null;
    const enviar = () => {
      let solto = false;
      try { solto = localStorage.getItem(CHAVE) === '1'; } catch {}
      quadro()?.postMessage({ segovMenuGuardado: solto }, '*');
    };
    const ouvir = (e: MessageEvent) => {
      // só vale o que vier do próprio quadro, e só estes avisos
      if (!e.source || e.source !== quadro()) return;
      if (e.data?.segovMenuPronto === true) enviar();
      else if (typeof e.data?.segovTela === 'string') {
        // registro de acessos: só o nome da tela interna aberta (o servidor aceita apenas nomes conhecidos)
        fetch('/api/acesso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tela: e.data.segovTela }) }).catch(() => {});
      }
      else if (typeof e.data?.segovMenuSolto === 'boolean') {
        try { localStorage.setItem(CHAVE, e.data.segovMenuSolto ? '1' : '0'); } catch {}
      }
    };
    window.addEventListener('message', ouvir);
    enviar(); // caso o quadro já tenha carregado antes
    quadro()?.postMessage({ segovPedirTela: true }, '*'); // idem para o nome da tela aberta
    return () => window.removeEventListener('message', ouvir);
  }, []);
  return null;
}
