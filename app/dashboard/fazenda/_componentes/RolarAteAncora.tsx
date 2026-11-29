'use client';
// Leva a tela até o ponto indicado no endereço (#destaque, #alerta-...). O sistema rola dentro de um quadro próprio,
// e a navegação interna nem sempre faz isso sozinha.
import { useEffect } from 'react';

export default function RolarAteAncora({ prefixo }: { prefixo: string }) {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id.startsWith(prefixo)) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [prefixo]);
  return null;
}
