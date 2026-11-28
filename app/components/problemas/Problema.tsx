// Componentes comuns de um problema: gravidade (cor + forma + texto), origem (etiqueta cinza com ícone),
// barra de fases com a frase e o histórico, e a legenda do alto das listas.
// Mesmo desenho dos componentes do protótipo da Governança (lib/projetosPrototipo/fonte.html).
import {
  FASES, GRAVIDADES, LEGENDA, ORIGENS, ROTULO_FASE, fraseSituacao, type Fase, type Gravidade, type Origem, type Situacao,
} from '@/lib/problemas/modelo';

const COR_GRAVIDADE: Record<Gravidade, string> = {
  grave: 'bg-red-50 text-red-800 border-red-300',
  atencao: 'bg-orange-50 text-orange-900 border-orange-400',
  em_dia: 'bg-emerald-50 text-emerald-800 border-emerald-300',
};

const ICONE: Record<Origem, string> = {
  sistema: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1', // engrenagem
  gestor: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  gabinete: 'M4 21V5l8-3 8 3v16M2 21h20M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
  controladoria: 'M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z',
};

export function SeloGravidade({ gravidade, texto }: { gravidade: Gravidade; texto?: string }) {
  const g = GRAVIDADES[gravidade];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${COR_GRAVIDADE[gravidade]}`}>
      <span aria-hidden="true">{g.simbolo}</span>{texto ?? g.rotulo}
    </span>
  );
}

export function EtiquetaOrigem({ origem }: { origem: Origem }) {
  const o = ORIGENS[origem];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700" title={o.frase}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={ICONE[origem]} />
      </svg>
      <span className="sr-only">{o.frase}</span>
      <span aria-hidden="true">{o.rotulo}</span>
    </span>
  );
}

export function BarraFases({ fase }: { fase: Fase }) {
  const atual = FASES.indexOf(fase);
  return (
    <ol aria-label="Fase do problema" className="flex items-stretch gap-0.5">
      {FASES.map((f, i) => {
        const [simbolo, situacao, classe] = i < atual ? ['✓', 'etapa cumprida', 'border-slate-200 bg-slate-100 text-slate-700']
          : i === atual ? ['●', 'etapa atual', 'border-[#0B3A4C] bg-[#0B3A4C] font-bold text-white']
            : ['○', 'etapa futura', 'border-slate-400 bg-white text-slate-700'];
        return (
          <li key={f} aria-current={i === atual ? 'step' : undefined} className={`min-w-0 flex-auto rounded border px-px py-1 text-center leading-tight ${classe}`}>
            <span aria-hidden="true" className="block text-xs">{simbolo}</span>
            <span className="block text-[10.5px]">{ROTULO_FASE[f]}</span>
            <span className="sr-only">, {situacao}</span>
          </li>
        );
      })}
    </ol>
  );
}

const dataBR = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export function Historico({ situacao }: { situacao: Situacao }) {
  return (
    <ol className="divide-y divide-slate-200 border-t border-slate-200">
      {situacao.historico.map((e, i) => (
        <li key={i} className="break-words py-1.5 text-xs text-slate-800">
          <b>{dataBR(e.data)}</b> · {e.quem} · {e.de ? `${ROTULO_FASE[e.de]} → ` : ''}{ROTULO_FASE[e.para]}
          <span className="block text-slate-600">{e.texto}</span>
        </li>
      ))}
    </ol>
  );
}

/** Barra, frase da situação e "Ver histórico". `hoje` no formato AAAA-MM-DD. */
export function Andamento({ situacao, hoje, titulo, validador = 'do controlador', semHistorico }: {
  situacao: Situacao; hoje: string; titulo: string; validador?: string; semHistorico?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <BarraFases fase={situacao.estado.fase} />
      <p className="break-words text-sm text-slate-800">{fraseSituacao(situacao, hoje, validador)}</p>
      {!semHistorico && (<details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#146484] underline underline-offset-2">
          Ver histórico<span className="sr-only">: {titulo}</span>
        </summary>
        <Historico situacao={situacao} />
      </details>)}
    </div>
  );
}

export function Legenda() {
  return <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">{LEGENDA}</p>;
}
