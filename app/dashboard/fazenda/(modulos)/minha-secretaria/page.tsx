// Tela do usuário de secretaria: só os pontos cobrados da própria secretaria, com o campo de resposta.
// Não mostra sugestões nem apontamentos (material interno de quem audita) nem outras secretarias.
import { exigir, usuarioDaSessao } from '@/lib/financas/auth';
import { brlCurto, pctBp } from '@/lib/financas/dinheiro';
import { fichaSecretaria } from '@/lib/financas/auditoria/dados';
import { ordenarPontos, situacaoPrazo } from '@/lib/financas/auditoria/regras';
import { SeloPonto } from '@/app/dashboard/fazenda/_componentes/CartaoPonto';
import { acaoResponderSecretaria } from './acoes';
import { acaoConcluirSecretaria } from '@/app/dashboard/fazenda/(modulos)/problemas-acoes';
import { problemasDosPontos } from '@/lib/compliance/ciclo';
import { chaveDoPonto, diaDe } from '@/lib/compliance/ligacao';
import { Andamento } from '@/app/components/problemas/Problema';

const ROT: Record<string, string> = { decisao: 'Decisão', conclusao: 'Conclusão informada', criado: 'Ponto aberto', resposta: 'Resposta', cobranca: 'Cobrança', status: 'Situação', prazo: 'Prazo' };

export default async function MinhaSecretaria() {
  const { s, db } = await exigir('secretaria_responder', 'Minha secretaria');
  const u = (await usuarioDaSessao(s))!;
  const hoje = new Date();
  const f = u.orgaoCod ? await fichaSecretaria(db, u.orgaoCod, hoje) : null;
  if (!f) return <div className="cartao text-sm">Seu usuário ainda não está ligado a uma secretaria. Fale com o administrador do sistema.</div>;

  const problemas = await problemasDosPontos(db, f.pontos);
  const resolvido = (p: (typeof f.pontos)[number]) => p.status === 'resolvido' && problemas.get(chaveDoPonto(p))?.estado.fase === 'resolvido';
  const pontos = ordenarPontos(f.pontos.filter((p) => !resolvido(p)), hoje);
  const resolvidos = f.pontos.filter(resolvido);
  const maisRecente = new Map<string, number>();
  for (const p of [...f.pontos].sort((a, b) => a.id - b.id)) if (p.status !== 'cancelado') maisRecente.set(chaveDoPonto(p), p.id);
  const pendentes = pontos.filter((p) => p.status === 'aberto');
  const atrasados = pendentes.filter((p) => situacaoPrazo(p, hoje) === 'atrasado').length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{f.orgao.orgaoNome}</h1>
        <p className="text-sm text-slate-600">
          {pendentes.length
            ? <>Há <b>{pendentes.length}</b> ponto(s) aguardando a sua resposta{atrasados ? <>, <b>{atrasados} com prazo vencido</b></> : ''}.</>
            : 'Nenhum ponto aguardando a sua resposta.'}
          {' '}As respostas ficam registradas com o seu nome e a data.
        </p>
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        {([
          ['Orçamento empenhado', pctBp(f.empenhadoBp), `${pctBp(f.tempoBp)} do ano já passou`],
          ['Saldo da dotação', brlCurto(f.saldo), f.saldo < BigInt(0) ? 'empenhado acima da dotação' : 'disponível para empenhar'],
          ['Liquidado e não pago', brlCurto(f.liquidadoNaoPago), 'entregue, ainda sem pagamento'],
          ['Vencem de hoje a 90 dias', String(f.vencendo.length), 'contratos'],
        ] as const).map(([r, v, sub]) => (
          <div key={r} className="cartao text-center"><div className="text-xs text-slate-500">{r}</div><div className="text-2xl font-bold">{v}</div><div className="text-xs text-slate-500">{sub}</div></div>
        ))}
      </div>

      {pontos.length === 0 && <div className="cartao text-sm text-slate-500">Nenhum ponto em andamento com esta secretaria.</div>}
      {pontos.map((p) => {
        const podeResponder = p.status === 'aberto' || p.status === 'respondido';
        const chave = chaveDoPonto(p);
        const pb = maisRecente.get(chave) === p.id ? problemas.get(chave) : undefined;
        const podeConcluir = podeResponder && !!pb && (pb.estado.fase === 'decidido' || pb.estado.fase === 'em_acao') && !pb.estado.concluido;
        return (
          <div key={p.id} className={`cartao ${situacaoPrazo(p, hoje) === 'atrasado' ? 'border-slate-800' : ''}`}>
            <div className="flex flex-wrap items-center gap-2">
              <SeloPonto p={p} hoje={hoje} />
              <b>{p.titulo}</b>
              <span className="text-xs text-slate-500 ml-auto">#{p.id} · aberto em {p.criadoEm.toLocaleDateString('pt-BR')}{p.prazo ? ` · prazo ${p.prazo.toLocaleDateString('pt-BR')}` : ''}</span>
            </div>
            {p.descricao && <p className="text-sm mt-1">{p.descricao}</p>}
            {p.baseLegal && <p className="text-xs text-slate-500">Base legal: {p.baseLegal}</p>}
            {/* o histórico completo do problema é de quem audita: a secretaria vê a fase aqui e os registros abaixo */}
            {pb && <div className="mt-2"><Andamento situacao={pb} hoje={diaDe(hoje)} titulo={p.titulo} semHistorico /></div>}
            <ol className="mt-2 border-l-2 border-slate-200 pl-3 space-y-1">
              {p.eventos.filter((e) => e.tipo !== 'nota').map((e) => (
                <li key={e.id} className="text-sm">
                  <span className="text-xs text-slate-500">{e.quando.toLocaleString('pt-BR')} · {e.por}</span>
                  <div><b>{ROT[e.tipo] ?? e.tipo}:</b> {e.texto}</div>
                </li>
              ))}
            </ol>
            {podeResponder && (
              <form action={acaoResponderSecretaria} className="mt-3 space-y-2">
                <input type="hidden" name="pontoId" value={p.id} />
                <textarea name="texto" required rows={3} placeholder="Sua resposta: o que foi feito, o que falta e até quando" className="campo w-full" />
                <button className="btn min-h-11">{p.status === 'respondido' ? 'Complementar resposta' : 'Enviar resposta'}</button>
              </form>
            )}
            {podeConcluir && (
              <form action={acaoConcluirSecretaria} className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                <input type="hidden" name="pontoId" value={p.id} />
                <textarea name="texto" required rows={2} maxLength={2000} placeholder="Terminou? Descreva o que foi feito" className="campo w-full" />
                <button className="btn-sec min-h-11">Informar que concluímos</button>
              </form>
            )}
          </div>
        );
      })}
      {resolvidos.length > 0 && (
        <details className="cartao">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold">Resolvidos ({resolvidos.length})</summary>
          <ul className="divide-y divide-slate-100">
            {resolvidos.map((p) => (
              <li key={p.id} className="py-2">
                <b className="text-sm">#{p.id} · {p.titulo}</b>
                <div className="mt-1 max-w-xl"><Andamento situacao={problemas.get(chaveDoPonto(p))!} hoje={diaDe(hoje)} titulo={p.titulo} semHistorico /></div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
