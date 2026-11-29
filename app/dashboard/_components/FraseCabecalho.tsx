// Assinatura do sistema no meio da faixa branca do alto (versão aberta no navegador). Fica por cima, sem ocupar
// espaço: a altura da faixa não muda. Quem usa só a mostra quando a faixa está livre. Em tela estreita não aparece,
// nem no aplicativo com a barra da janela liberada, onde a frase já está na linha azul (ver globals.css).
export default function FraseCabecalho() {
  return (
    <p className="frase-cabecalho hidden lg:block absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-xs text-slate-500 pointer-events-none">
      <strong className="font-semibold text-[#2F7F78]">Inteligência Pública</strong> - Decisões baseadas em dados, entregas dentro da lei.
    </p>
  );
}
