// Barra do alto com a assinatura do sistema no centro. No aplicativo instalado (Chrome/Edge no computador) ela
// ocupa a própria barra da janela; no navegador comum vira uma faixa fina no topo. As regras ficam em globals.css.
export default function BarraTitulo() {
  return (
    <div className="barra-titulo">
      <span className="barra-titulo-nome">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-192.png" alt="" width={18} height={18} />
        SEGOV.TECH
      </span>
      <p className="barra-titulo-frase">
        <strong>Inteligência Pública</strong> - Decisões baseadas em dados, entregas dentro da lei.
      </p>
    </div>
  );
}
