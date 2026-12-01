'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useTopbar } from '@/contexts/topbar';
import type { GrupoMenu, ItemMenu } from '@/lib/financas/menu';

const HOJE = '/dashboard/fazenda/hoje';

const casa = (rota: string, caminho: string) => caminho === rota || caminho.startsWith(`${rota}/`);
const doItem = (i: ItemMenu, caminho: string) => [i.href.split('?')[0], ...(i.rotas ?? [])].some((r) => casa(r, caminho));

/**
 * Moldura do Compliance no mesmo modelo das telas de Governança: menu claro à esquerda com a marca da Prefeitura,
 * barra branca no alto com o "Atualizar" e abas sublinhadas para as opções da área aberta. Em tela estreita o menu
 * vai para o alto, em linhas.
 *
 * O alfinete fixa o menu aberto ou o solta: solto, fica só uma faixa fina e ele abre por cima da tela quando o mouse
 * chega perto (também pelo teclado ou por toque na faixa). A escolha fica guardada neste navegador.
 *
 * "Modo apresentação", como na Governança: esconde o menu e as abas e amplia o conteúdo. Esc ou o mesmo botão sai.
 */
export default function MenuCompliance({ grupos, children }: { grupos: GrupoMenu[]; children: ReactNode }) {
  const caminho = usePathname();
  const { hideAtualizar } = useTopbar();
  const aberto = grupos.find((g) => g.itens.some((i) => doItem(i, caminho)));
  // só para quem tem a tela Hoje no menu (a Secretaria não tem)
  const voltarParaHoje = caminho !== HOJE && grupos.some((g) => g.itens.some((i) => i.href === HOJE));
  const [apresentando, setApresentando] = useState(false);
  const [fixado, setFixado] = useState(true);
  const [sobre, setSobre] = useState(false);
  useEffect(() => {
    try { setFixado(localStorage.getItem('segov_menu_compliance_solto') !== '1'); } catch {}
  }, []);
  useEffect(() => { setSobre(false); }, [caminho]);
  const alternaFixado = () => {
    const novo = !fixado;
    setFixado(novo);
    setSobre(false);
    try { localStorage.setItem('segov_menu_compliance_solto', novo ? '0' : '1'); } catch {}
    // a largura do conteúdo muda: as tabelas se ajustam de novo
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  };
  useEffect(() => {
    if (!apresentando) return;
    const sair = (e: KeyboardEvent) => { if (e.key === 'Escape') setApresentando(false); };
    window.addEventListener('keydown', sair);
    return () => window.removeEventListener('keydown', sair);
  }, [apresentando]);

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
      <nav aria-label="Compliance"
        onMouseEnter={() => setSobre(true)} onMouseLeave={() => setSobre(false)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSobre(false); }}
        className={`${apresentando ? 'hidden' : ''} relative shrink-0 ${fixado ? 'lg:w-52' : 'lg:w-5 lg:z-30'} bg-[#ECF8FD] border-b lg:border-b-0 lg:border-r border-[#DDE2E9] print:hidden`}>
        {!fixado && (
          <button type="button" onClick={() => setSobre(true)} onFocus={() => setSobre(true)} aria-expanded={sobre} aria-label="Abrir o menu do Compliance" title="Abrir o menu"
            className="hidden lg:flex sticky top-0 h-[calc(100dvh-var(--altura-topo))] w-full items-center justify-center text-lg font-semibold text-[#146484] hover:bg-[#D3EFFA]">
            <span aria-hidden="true">›</span>
          </button>
        )}
        {/* solto: a lista abre por cima do conteúdo, ao lado da faixa */}
        <div className={fixado ? 'lg:h-full' : `${sobre ? '' : 'lg:hidden'} lg:absolute lg:left-0 lg:top-0 lg:bottom-0 lg:w-52 lg:bg-[#ECF8FD] lg:shadow-xl lg:border-r lg:border-[#C3CBD6]`}>
        <div className="lg:sticky lg:top-0 lg:max-h-[calc(100dvh-var(--altura-topo))] lg:overflow-y-auto">
          <div aria-hidden="true" className="h-1" style={{ background: 'linear-gradient(90deg,#64BC9C,#5CBCB4,#5C7CBC,#B43C8C,#E45424)' }} />
          <div className="px-4 py-3 border-b border-[#DDE2E9]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/fazenda/nova-lima.png" alt="Prefeitura de Nova Lima" className="h-12 w-auto" />
            <div className="mt-2 flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#0F4C64]">Compliance</p>
              <button type="button" onClick={alternaFixado} aria-pressed={fixado}
                aria-label={fixado ? 'Soltar o menu (recolher)' : 'Fixar o menu aberto'} title={fixado ? 'Soltar o menu (recolher)' : 'Fixar o menu aberto'}
                className={`hidden lg:inline-flex p-1.5 rounded-[3px] border ${fixado ? 'border-[#146484] bg-[#146484] text-white' : 'border-[#7C8796] bg-white text-[#0F4C64] hover:bg-[#D3EFFA]'}`}>
                <svg className="w-3.5 h-3.5" fill={fixado ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5zM12 14v6" />
                </svg>
              </button>
            </div>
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
        </div>
      </nav>

      <div className="flex-1 min-w-0">
        {/* no celular a barra do sistema, com o menu lateral e o "Atualizar", continua acima */}
        <div className="hidden md:flex items-center justify-end gap-3 bg-white border-b border-[#C3CBD6] px-5 py-2 print:hidden">
          <button type="button" onClick={() => setApresentando((v) => !v)} aria-pressed={apresentando}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-xs font-medium border ${apresentando ? 'border-[#146484] bg-[#146484] text-white hover:bg-[#0F4C64]' : 'border-[#7C8796] bg-white text-[#0F4C64] hover:bg-[#ECF8FD]'}`}>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5h18v11H3zM12 16v4M8 20h8" />
            </svg>
            {apresentando ? 'Sair da apresentação' : 'Modo apresentação'}
          </button>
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
        <div className="max-w-[1800px] mx-auto px-3 sm:px-5 pt-3" style={apresentando ? { zoom: 1.12 } : undefined}>
          {voltarParaHoje && (
            <Link href={HOJE}
              className="mb-3 inline-flex min-h-11 items-center px-4 rounded-[3px] border border-[#146484] bg-white text-[13px] font-semibold text-[#0F4C64] hover:bg-[#ECF8FD] print:hidden">
              ← Voltar para Hoje
            </Link>
          )}
          {!apresentando && aberto && aberto.itens.length > 1 && (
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
