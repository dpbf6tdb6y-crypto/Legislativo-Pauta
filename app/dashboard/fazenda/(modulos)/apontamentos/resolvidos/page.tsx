import { exigir, podeNaGestao } from '@/lib/financas/auth';
import { lerProblemas } from '@/lib/compliance/problemas';
import AbasAuditoriaInterna from '@/app/dashboard/fazenda/_componentes/AbasAuditoriaInterna';
import { BarraFases, EtiquetaOrigem, Historico, Legenda, SeloGravidade } from '@/app/components/problemas/Problema';
import { fraseSituacao } from '@/lib/problemas/modelo';
import { diaDe } from '@/lib/compliance/ligacao';
import { acaoReabrir } from '../../problemas-acoes';
import BotaoEnviar from '../../hoje/BotaoEnviar';
import { BOTAO_SECUNDARIO } from '@/app/dashboard/fazenda/_componentes/ControlesProblema';

// Registro da auditoria: o que foi resolvido, com a linha do tempo. Nada daqui é apagado.
export const dynamic = 'force-dynamic';

export default async function Resolvidos() {
  const { s, db } = await exigir('apontamentos', 'Resolvidos');
  const lista = (await lerProblemas(db))
    .filter((p) => p.estado.fase === 'resolvido')
    .sort((a, b) => b.estado.resolvidoEm.localeCompare(a.estado.resolvidoEm));
  const podeReabrir = podeNaGestao(s, 'auditoria_gerir');
  const hoje = diaDe(new Date());

  return (
    <div className="space-y-3">
      <AbasAuditoriaInterna atual="apontamentos/resolvidos" />
      <h1 className="text-lg font-semibold">Auditoria interna · resolvidos</h1>
      <p className="text-xs text-slate-600">Cada assunto resolvido fica aqui com a linha do tempo completa.</p>
      {!lista.length && <p className="cartao text-sm text-slate-600">Nenhum assunto resolvido até agora.</p>}
      {lista.length > 0 && <Legenda />}
      {lista.map((p) => (
        <article key={p.chave} className="cartao space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SeloGravidade gravidade={p.gravidade} /><EtiquetaOrigem origem={p.origem} />
            {p.baseLegal && <span className="text-xs text-slate-500">{p.baseLegal}</span>}
          </div>
          <h2 className="break-words text-base font-bold text-slate-900">{p.titulo}</h2>
          <div className="max-w-xl"><BarraFases fase={p.estado.fase} /></div>
          <p className="text-sm text-slate-800">{fraseSituacao(p, hoje, 'do controlador')}</p>
          <Historico situacao={p} />
          {podeReabrir && (
            <details>
              <summary className={`${BOTAO_SECUNDARIO} cursor-pointer list-none`}>Reabrir</summary>
              <form action={acaoReabrir} className="mt-2 max-w-xl space-y-2">
                <input type="hidden" name="chave" value={p.chave} />
                <label className="block text-xs font-semibold text-slate-700">Por que reabrir
                  <textarea name="texto" required rows={2} maxLength={1000} className="campo mt-1 block min-h-11 w-full" />
                </label>
                <BotaoEnviar className={BOTAO_SECUNDARIO}>Reabrir assunto</BotaoEnviar>
              </form>
            </details>
          )}
        </article>
      ))}
    </div>
  );
}
