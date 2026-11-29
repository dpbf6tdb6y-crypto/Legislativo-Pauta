'use client';
// Compliance e Governança no computador: nenhuma tabela com rolagem para o lado. Para cada uma que não cabe,
// em ordem: aperta o espaçamento; deixa o nome da 1ª coluna quebrar em linhas; e, se ainda faltar, reduz a
// tabela inteira até caber. Os valores nunca são abreviados nem cortados. No celular fica a rolagem de sempre.
// Também vale para quadros largos marcados com data-ajustar. Os estilos de data-compacta estão em globals.css.
import { useEffect } from 'react';

const MINIMO = 0.65;

function ajustar(el: HTMLElement) {
  el.removeAttribute('data-compacta');
  el.style.zoom = '';
  const pai = el.parentElement;
  if (!pai || window.innerWidth < 768) return;
  const estilo = getComputedStyle(pai);
  const cabe = pai.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
  if (cabe <= 0) return; // escondida (ex.: dentro de um "details" fechado)
  const largura = () => Math.max(el.offsetWidth, el.scrollWidth);
  for (const nivel of ['1', '2']) {
    if (largura() <= cabe + 1) return;
    el.setAttribute('data-compacta', nivel);
  }
  if (largura() > cabe + 1) el.style.zoom = String(Math.max(MINIMO, Math.floor((cabe / largura()) * 1000) / 1000));
}

export default function AjustarTabelas() {
  useEffect(() => {
    const raiz = document.querySelector('main') ?? document.body;
    let quadro = 0;
    const todas = () => raiz.querySelectorAll<HTMLElement>('table, [data-ajustar]').forEach(ajustar);
    const agendar = () => { clearTimeout(quadro); quadro = window.setTimeout(todas, 30); };
    let ultima = 0;
    const tamanho = new ResizeObserver(() => { if (raiz.clientWidth !== ultima) { ultima = raiz.clientWidth; agendar(); } });
    const conteudo = new MutationObserver(agendar);
    tamanho.observe(raiz);
    conteudo.observe(raiz, { childList: true, subtree: true, characterData: true });
    raiz.addEventListener('toggle', agendar, true);
    window.addEventListener('resize', agendar);
    document.fonts?.ready.then(agendar);
    agendar();
    return () => {
      clearTimeout(quadro);
      tamanho.disconnect(); conteudo.disconnect();
      raiz.removeEventListener('toggle', agendar, true);
      window.removeEventListener('resize', agendar);
    };
  }, []);
  return null;
}
