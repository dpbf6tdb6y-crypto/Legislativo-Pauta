'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useTopbar } from '@/contexts/topbar';
import type { GrupoMenu, ItemMenu } from '@/lib/financas/menu';

const casa = (rota: string, caminho: string) => caminho === rota || caminho.startsWith(`${rota}/`);
const doItem = (i: ItemMenu, caminho: string) => [i.href.split('?')[0], ...(i.rotas ?? [])].some((r) => casa(r, caminho));

/**
 * Moldura do Compliance no mesmo modelo das telas de Governança: menu claro à esquerda com a marca da Prefeitura,
 * barra branca no alto com o "Atualizar" e abas sublinhadas para as opções da área aberta. Em tela estreita o menu
 * vai para o alto, em linhas.
 */
export default function MenuCompliance({ grupos, children }: { grupos: GrupoMenu[]; children: ReactNode }) {
  const caminho = usePathname();
  const { hideAtualizar } = useTopbar();
  const aberto = grupos.find((g) => g.itens.some((i) => doItem(i, caminho)));

  const link = (i: ItemMenu, rotulo: string) => {
    const ativo = doItem(i, caminho);
    return (
      <li key={i.href}>
        <Link href={i.href} aria-current={ativo ? 'page' : undefined}
          className={`flex min-h-10 items-center px-3 lg:px-4 text-[13.5px] border-l-4 ${ativo ? 'bg-[#D3EFFA] border-[#4BC0E7] text-[#0B3A4C] font-semibold' : 'border-transparent text-[#44505E] hover:bg-[#D3EFFA]/70 hover:text-[#0F4C64]'}`}>
          {rotulo}
        </Link>
      </li>
    );
  };

  return (
    <div className="compliance -mx-3 sm:-mx-5 -mt-3 flex flex-col lg:flex-row lg:items-stretch min-h-[calc(100dvh-var(--altura-topo))] print:m-0">
      <nav aria-label="Compliance" className="shrink-0 lg:w-56 bg-[#ECF8FD] border-b lg:border-b-0 lg:border-r border-[#DDE2E9] print:hidden">
        <div className="lg:sticky lg:top-0 lg:max-h-[calc(100dvh-var(--altura-topo))] lg:overflow-y-auto">
          <div aria-hidden="true" className="h-1" style={{ background: 'linear-gradient(90deg,#64BC9C,#5CBCB4,#5C7CBC,#B43C8C,#E45424)' }} />
          <div className="px-4 py-3 border-b border-[#DDE2E9]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/fazenda/nova-lima.png" alt="Prefeitura de Nova Lima" className="h-12 w-auto" />
            <p className="mt-2 text-[13px] font-semibold text-[#0F4C64]">Compliance</p>
          </div>
          <ul className="flex flex-wrap lg:block py-2">
            {grupos.flatMap((g, n) => {
              if (g.itens.length === 1) {
                // um item solto logo depois de um grupo ganha um traço, para não parecer parte dele
                const traco = n > 0 && grupos[n - 1].itens.length > 1
                  ? [<li key={`traco-${g.rotulo}`} aria-hidden="true" className="hidden lg:block mx-4 my-2 border-t border-[#C3CBD6]" />] : [];
                return [...traco, link(g.itens[0], g.rotulo)];
              }
              return [
                <li key={`titulo-${g.rotulo}`} className="hidden lg:block px-5 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{g.rotulo}</li>,
                ...g.itens.map((i) => link(i, i.rotulo)),
              ];
            })}
          </ul>
        </div>
      </nav>

      <div className="flex-1 min-w-0">
        {/* no celular a barra do sistema, com o menu lateral e o "Atualizar", continua acima */}
        <div className="hidden md:flex items-center justify-between gap-3 bg-white border-b border-[#C3CBD6] px-5 py-2 print:hidden">
          <p className="leading-tight">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500">Prefeitura Municipal</span>
            <span className="block text-sm font-semibold text-[#0B3A4C]">Nova Lima</span>
          </p>
          {!hideAtualizar && (
            <button type="button" onClick={() => window.location.reload()} title="Atualizar sistema"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-xs font-medium border border-[#7C8796] text-[#0F4C64] bg-white hover:bg-[#ECF8FD]">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Atualizar
            </button>
          )}
        </div>
        <div className="max-w-[1800px] mx-auto px-3 sm:px-5 pt-3">
          {aberto && aberto.itens.length > 1 && (
            <ul className="flex flex-wrap mb-3 bg-white border border-[#DDE2E9] rounded-[3px] print:hidden">
              {aberto.itens.map((i) => {
                const ativo = doItem(i, caminho);
                return (
                  <li key={i.href}>
                    <Link href={i.href} aria-current={ativo ? 'page' : undefined}
                      className={`inline-flex min-h-11 items-center px-4 text-[13px] border-b-[3px] ${ativo ? 'border-[#146484] text-[#0F4C64] font-semibold' : 'border-transparent text-[#44505E] font-medium hover:bg-[#ECF8FD]'}`}>
                      {i.rotulo}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
