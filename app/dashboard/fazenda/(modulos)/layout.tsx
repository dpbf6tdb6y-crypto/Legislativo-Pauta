import type { ReactNode } from 'react';
import { sessaoAtual } from '@/lib/financas/auth';
import { dbDa } from '@/lib/financas/db';
import { PERFIS, veTecnico } from '@/lib/financas/perfis';
import ForaDaHoje from '@/app/dashboard/fazenda/_componentes/ForaDaHoje';
import { gruposDoPerfil } from '@/lib/financas/menu';
import { dataCurta, frescorFontes, idadeDias, STATUS_TERMINADA } from '@/lib/financas/coleta/frescor';
import AjustarTabelas from '@/app/dashboard/_components/AjustarTabelas';
import MenuCompliance from '@/app/dashboard/fazenda/_componentes/MenuCompliance';

// Compliance. Fica dentro do layout do SEGOV (menu lateral);
// aqui só o menu das áreas e a faixa com a data dos dados do portal. Cada página confere a própria permissão.
export const dynamic = 'force-dynamic';


export default async function LayoutModulos({ children }: { children: ReactNode }) {
  const s = await sessaoAtual();
  // sem perfil da Gestão: só a página (a de "sem permissão" explica o que falta)
  if (!s) return <div className="max-w-[1800px] mx-auto">{children}</div>;

  const db = dbDa(s.prefeituraId);
  const ultima = await db.coleta.findFirst({ where: { status: { in: STATUS_TERMINADA } }, orderBy: { id: 'desc' } });
  // a data que vale é a de cada fonte (arquivo baixado), não a da última coleta: coleta parcial ou travada não atualiza o resto
  const fontes = await frescorFontes(db);
  const hoje = new Date();
  const diarias = fontes.filter((f) => f.diaria && f.baixadoEm);
  const velha = diarias.some((f) => idadeDias(f.baixadoEm, hoje) > 1.5);
  const cor = !diarias.length || ultima?.status === 'falha' ? 'bg-red-100 text-red-900' : velha || ultima?.status === 'divergencia' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900';
  const desp = fontes.find((f) => f.chave === 'despesa')?.baixadoEm;
  const resumoFontes = fontes.filter((f) => f.baixadoEm && !['despesa', 'receita', 'restos', 'natureza', 'funcao'].includes(f.chave))
    .map((f) => `${f.nome.replace(' (SICONFI)', '')} ${dataCurta(f.baixadoEm!)}`).join(' · ');

  return (
    <MenuCompliance grupos={gruposDoPerfil(s.perfil, s.master)}>
      {/* fonte das telas de Governança */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" />
      <div className="bg-white border border-[#DDE2E9] rounded-[3px] mb-3 overflow-hidden print:hidden empty:hidden">
        {/* detalhes da coleta só para o administrador; os demais veem a data. Na tela Hoje, o cabeçalho próprio substitui a faixa. */}
        <ForaDaHoje>
          <div className={`text-xs px-4 py-1.5 ${veTecnico(s.perfil) ? cor : 'bg-slate-50 text-slate-700'}`}>
            <span className="float-right opacity-80 ml-3">{s.nome} · {PERFIS[s.perfil]?.nome}</span>
            {!desp
              ? <>Ainda não há dados do portal.</>
              : veTecnico(s.perfil)
                ? <>Despesa e receita baixadas em <b>{dataCurta(desp)}</b>{velha && <b> · dados do portal desatualizados</b>}{resumoFontes && <> · {resumoFontes}</>}{ultima && <> · última coleta: <b>{ultima.status === 'ok' ? 'ok' : ultima.status === 'divergencia' ? 'com divergência na conferência' : 'falhou'}</b></>}</>
                : <>Dados do portal de <b>{dataCurta(desp)}</b>{(velha || ultima?.status !== 'ok') && <> · veja o selo de confiança na tela Hoje</>}</>}
          </div>
        </ForaDaHoje>
      </div>
      {children}
      <AjustarTabelas />
    </MenuCompliance>
  );
}
