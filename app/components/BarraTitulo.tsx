// Assinatura do sistema no centro da barra da janela do aplicativo instalado (Chrome/Edge no computador).
// Fora desse modo não aparece. As regras ficam em globals.css.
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
