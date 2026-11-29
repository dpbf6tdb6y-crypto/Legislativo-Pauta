'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTopbar } from '@/contexts/topbar';
import type { GrupoMenu, ItemMenu } from '@/lib/financas/menu';

const casa = (rota: string, caminho: string) => caminho === rota || caminho.startsWith(`${rota}/`);
const doItem = (i: ItemMenu, caminho: string) => [i.href, ...(i.rotas ?? [])].some((r) => casa(r, caminho));

/** No modelo do painel anterior: logo da prefeitura, áreas em pílulas (a aberta em rosa) e, abaixo, as opções da área em abas sublinhadas. */
export default function MenuCompliance({ grupos }: { grupos: GrupoMenu[] }) {
  const caminho = usePathname();
  const { hideAtualizar } = useTopbar();
  const aberto = grupos.find((g) => g.itens.some((i) => doItem(i, caminho)));
  return (
    <nav aria-label="Compliance">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fazenda/nova-lima.png" alt="Prefeitura de Nova Lima" className="h-11 w-auto shrink-0" />
        <ul className="flex flex-wrap items-center gap-1">
          {grupos.map((g) => {
            const ativo = g === aberto;
            return (
              <li key={g.rotulo}>
                <Link href={g.itens[0].href} aria-current={ativo ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center text-[13.5px] px-3.5 py-1.5 rounded-full ${ativo ? 'bg-[#E10C8C] text-white font-semibold' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}>
                  {g.rotulo}
                </Link>
              </li>
            );
          })}
        </ul>
        {/* no computador; no celular o botão continua na faixa do alto */}
        {!hideAtualizar && (
          <button type="button" onClick={() => window.location.reload()} title="Atualizar sistema"
            className="hidden md:inline-flex ml-auto items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Atualizar
          </button>
        )}
      </div>
      {aberto && aberto.itens.length > 1 && (
        <ul className="flex flex-wrap gap-5 px-6 border-t border-slate-100">
          {aberto.itens.map((i) => {
            const ativo = doItem(i, caminho);
            return (
              <li key={i.href}>
                <Link href={i.href} aria-current={ativo ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center text-[13px] py-2.5 border-b-2 ${ativo ? 'border-[#1F6FEB] text-slate-900 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                  {i.rotulo}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}
