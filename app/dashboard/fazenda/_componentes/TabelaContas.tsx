'use client';
// "Todas as contas" da Receita: a coluna Conta começa só com o número; a seta de cada linha mostra o nome, e a do
// título mostra ou esconde todos. A sigla identifica a conta com o nome escondido. Conta sem sigla mostra o nome.
import { useState } from 'react';
import type { ReactNode } from 'react';

export interface LinhaConta {
  cod: string; nome: string; sigla: string | null;
  previsto: string; arrecadado: string; pctPrevisto: string;
  /** comprimento da barra, de 0 a 100, em relação à maior conta da lista */
  barra: number; peso: string;
  vinculo: ReactNode;
}

const grade = (aberta: boolean) => ({
  gridTemplateColumns: `${aberta ? 'minmax(0,1.5fr)' : '8.5rem'} ${aberta ? 'minmax(0,1fr)' : 'minmax(0,1.2fr)'} 6.5rem 6.5rem 4.5rem ${aberta ? '9rem' : '11rem'} ${aberta ? '11rem' : '14rem'}`,
});

const Seta = ({ aberta }: { aberta: boolean }) => <span aria-hidden="true" className="inline-block w-3 text-[#146484]">{aberta ? '▾' : '▸'}</span>;

export default function TabelaContas({ linhas, cor, rotuloTotal, total }: { linhas: LinhaConta[]; cor: string; rotuloTotal: string; total: string }) {
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const comNome = linhas.filter((l) => l.sigla);
  const todas = comNome.length > 0 && comNome.every((l) => abertas.has(l.cod));
  const alguma = abertas.size > 0 || linhas.some((l) => !l.sigla);
  const colunas = grade(alguma);
  const alterna = (cod: string) => setAbertas((a) => { const n = new Set(a); if (n.has(cod)) n.delete(cod); else n.add(cod); return n; });

  return (
    <div className="overflow-x-auto">
      <div data-ajustar className="min-w-[980px] text-xs">
        <div className="grid items-end gap-x-3 border-b border-slate-200 pb-1 text-slate-500" style={colunas}>
          <button type="button" onClick={() => setAbertas(todas ? new Set() : new Set(comNome.map((l) => l.cod)))} aria-pressed={todas}
            title={todas ? 'Esconder todos os nomes' : 'Mostrar todos os nomes'} className="justify-self-start rounded-[3px] border border-[#146484] bg-[#ECF8FD] px-2 py-0.5 font-semibold text-[#146484]">
            <Seta aberta={todas} /> Conta
          </button>
          <span className="font-semibold text-[#0F4C64]">Sigla</span>
          <span className="text-right">Previsto atual</span><span className="text-right">Arrecadado</span><span className="text-right">% previsto</span><span>Peso na categoria</span><span>Vinculação</span>
        </div>
        {/* o número é a posição na lista, que vem da maior para a menor arrecadação */}
        {linhas.map((l, posicao) => {
          const aberta = !l.sigla || abertas.has(l.cod);
          return (
            <div key={l.cod} className="grid items-center gap-x-3 border-b border-slate-100 py-1 hover:bg-slate-50" style={colunas} title={`${l.cod} · ${l.nome}`}>
              <span className="min-w-0">
                {l.sigla ? (
                  <button type="button" onClick={() => alterna(l.cod)} aria-expanded={aberta} aria-label={`${aberta ? 'Esconder' : 'Mostrar'} o nome da conta ${l.cod}`} className="font-mono text-slate-500 hover:text-[#146484] whitespace-nowrap">
                    <Seta aberta={aberta} /> {l.cod}
                  </button>
                ) : <span className="font-mono text-slate-500 pl-4">{l.cod}</span>}
                {aberta && <span className="block pl-4 break-words">{l.nome}</span>}
              </span>
              <span className="min-w-0 break-words font-semibold text-[#0B3A4C]"><span className="tabular-nums">{posicao + 1}</span> - {l.sigla ?? '—'}</span>
              <span className="text-right tabular-nums whitespace-nowrap">{l.previsto}</span>
              <span className="text-right tabular-nums whitespace-nowrap font-semibold">{l.arrecadado}</span>
              <span className="text-right tabular-nums whitespace-nowrap">{l.pctPrevisto}</span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 flex-1 rounded bg-slate-100"><span className="block h-1.5 rounded" style={{ width: `${l.barra}%`, background: cor }} /></span>
                <span className="w-12 text-right tabular-nums font-bold text-slate-900">{l.peso}</span>
              </span>
              <span className="truncate whitespace-nowrap">{l.vinculo}</span>
            </div>
          );
        })}
        <div className="grid items-center gap-x-3 pt-1 font-semibold" style={colunas}>
          <span className="col-span-2">{rotuloTotal}</span><span /><span className="text-right tabular-nums">{total}</span><span /><span /><span />
        </div>
      </div>
    </div>
  );
}
