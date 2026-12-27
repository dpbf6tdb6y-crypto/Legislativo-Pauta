import Link from 'next/link';
import { nivelConfianca } from '@/lib/financas/contratos/texto';
import { FORMA } from '@/lib/compliance/faixas';
import { pode } from '@/lib/financas/perfis';
import { REGRAS } from '@/lib/financas/regras/motor';
import { ROTULO_FASE, type Fase } from '@/lib/problemas/modelo';
import { apontamentosLigados, emAberto, REGRAS_FINANCEIRAS as FINANCEIRAS, situacaoDados } from '@/lib/financas/contratos/consultas';
import { carregarContratos } from '@/lib/financas/contratos/dados';
import { AbasContratos, BASE, dia, Evidencias, exigirInteligencia, LegendaSemaforo, montarHref, Paginas, PeDados, Selo } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import FormFiltros from '@/app/dashboard/fazenda/_componentes/FormFiltros';

const TAM = 40;
type P = { gravidade?: string; risco?: string; secretaria?: string; fornecedor?: string; fase?: string; grupo?: string; pg?: string };

export default async function Auditoria({ searchParams: f }: { searchParams: P }) {
  const { s, db } = await exigirInteligencia('Contratos: auditoria preventiva', JSON.stringify(f), 'apontamentos');
  const hoje = new Date(), pg = Math.max(1, Number(f.pg) || 1);
  const [aps, dados, regs] = await Promise.all([apontamentosLigados(db, hoje), situacaoDados(db, hoje), db.regra.findMany()]);
  const cs = new Map((await carregarContratos(db, hoje, { ids: [...new Set(aps.map((a) => a.contratoId).filter((x): x is number => !!x))] })).map((c) => [c.id, c]));
  const sec = (a: (typeof aps)[number]) => (a.contratoId && cs.get(a.contratoId)?.secretaria) || 'Secretaria não identificada', q = (f.fornecedor ?? '').toUpperCase();
  const base = aps.filter((a) => (!f.risco || a.regraCodigo === f.risco) && (!f.secretaria || sec(a) === f.secretaria) && (!f.grupo || FINANCEIRAS.includes(a.regraCodigo)) &&
    (!q || (a.contratoId && `${cs.get(a.contratoId)?.fornecedorNome} ${cs.get(a.contratoId)?.fornecedorDoc}`.toUpperCase().includes(q))) &&
    (f.fase === 'resolvido' ? a.fase === 'resolvido' : f.fase === 'vencidos' ? emAberto(a) && a.vencido : f.fase === 'todos' ? true : f.fase ? a.fase === f.fase && emAberto(a) : emAberto(a)));
  const ls = base.filter((a) => !f.gravidade || a.gravidade === f.gravidade).sort((a, b) => Number(b.gravidade === 'grave') - Number(a.gravidade === 'grave') || b.id - a.id);
  const propostas = REGRAS.filter((r) => /^IC/.test(r.codigo) && regs.find((x) => x.codigo === r.codigo)?.estado !== 'aprovada').length;
  const op = (xs: string[]) => [...new Set(xs)].sort();
  return (
    <div className="space-y-3">
      <AbasContratos atual="auditoria" perfil={s.perfil} />
      <div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-semibold mr-auto">Auditoria preventiva dos contratos</h1><Link className="btn-sec" href="/dashboard/fazenda/apontamentos">Classificar e encaminhar</Link><Link className="btn-sec" href="/dashboard/fazenda/regras">Regras</Link></div>
      <p className="text-sm text-slate-600">Cada linha é um indício para conferência humana, não uma irregularidade. O andamento é o mesmo da Auditoria interna, e só o controlador confirma o encerramento.</p>
      {propostas > 0 && <p className="cartao text-sm">{propostas} regra(s) de contratos ainda não aprovadas: elas não geram apontamento. {pode(s.perfil, 'regras_aprovar') && <Link className="text-emerald-700 hover:underline" href="/dashboard/fazenda/regras">Revisar as regras</Link>}</p>}
      <div className="flex flex-wrap gap-2">
        {([[undefined, 'Todas'], ['grave', 'Graves'], ['atencao', 'Atenção']] as const).map(([k, r]) => <Link key={r} href={montarHref(f, { gravidade: k, pg: undefined })} className={f.gravidade === k ? 'btn' : 'btn-sec'}>{k && <span aria-hidden="true" className={f.gravidade === k ? '' : k === 'grave' ? 'text-red-600' : 'text-orange-500'}>{FORMA[k]} </span>}{r} ({base.filter((a) => !k || a.gravidade === k).length})</Link>)}
      </div>
      <LegendaSemaforo />
      <FormFiltros><div className="cartao flex flex-wrap items-end gap-2">
        {f.gravidade && <input type="hidden" name="gravidade" value={f.gravidade} />}{f.grupo && <input type="hidden" name="grupo" value={f.grupo} />}
        <label className="text-xs">Tipo de risco<select name="risco" defaultValue={f.risco ?? ''} className="campo block py-1 max-w-[18rem]"><option value="">Todos</option>{op(aps.map((a) => a.regraCodigo)).map((k) => <option key={k} value={k}>{k} · {REGRAS.find((r) => r.codigo === k)?.titulo}</option>)}</select></label>
        <label className="text-xs">Secretaria<select name="secretaria" defaultValue={f.secretaria ?? ''} className="campo block py-1 max-w-[16rem]"><option value="">Todas</option>{op(aps.map(sec)).map((k) => <option key={k}>{k}</option>)}</select></label>
        <label className="text-xs">Fornecedor<input name="fornecedor" defaultValue={f.fornecedor ?? ''} className="campo block py-1" placeholder="nome ou CNPJ" /></label>
        <label className="text-xs">Situação<select name="fase" defaultValue={f.fase ?? ''} className="campo block py-1"><option value="">Em aberto</option><option value="vencidos">Prazo vencido</option>{Object.entries(ROTULO_FASE).map(([k, r]) => <option key={k} value={k}>{r}</option>)}<option value="todos">Todas</option></select></label>
        <button className="btn-sec">Filtrar</button><Link className="btn-sec" href="?">Limpar</Link>
      </div></FormFiltros>
      {!ls.length && <div className="cartao text-sm text-slate-500">Nenhum apontamento com esses filtros. Isso não garante que esteja tudo regular.</div>}
      {ls.slice((pg - 1) * TAM, pg * TAM).map((a) => {
        const c = a.contratoId ? cs.get(a.contratoId) : null, r = regs.find((x) => x.codigo === a.regraCodigo);
        return (
          <article key={a.id} className="cartao text-sm">
            <div className="flex flex-wrap items-center gap-2"><Selo tom={a.gravidade === 'grave' ? 'grave' : 'atencao'}>{a.gravidade === 'grave' ? 'Grave' : 'Atenção'}</Selo><b>{r?.titulo ?? a.regraCodigo}</b><span className="text-xs text-slate-500">#{a.id} · {a.regraCodigo} versão {a.regraVersao}{a.confianca && ` · confiança ${nivelConfianca(a.confianca)}`}</span><span className="ml-auto"><Selo tom={a.fase === 'resolvido' ? 'bom' : a.vencido ? 'grave' : 'neutro'}>{ROTULO_FASE[a.fase as Fase] ?? a.fase}{a.vencido ? ' · prazo vencido' : ''}</Selo></span></div>
            <p className="mt-1">{a.resumo}</p>
            <p className="text-xs text-slate-500">{c ? <><Link className="text-emerald-700 hover:underline" href={`${BASE}/${c.id}`}>Contrato {c.numero}/{c.ano}</Link> · {c.fornecedorNome} · {sec(a)}</> : 'Sem contrato confirmado'}{a.responsavel && ` · responsável: ${a.responsavel}`}{a.prazo && ` · prazo: ${a.prazo.split('-').reverse().join('/')}`}</p>
            {r?.baseLegal && <p className="text-xs text-slate-500">Base legal: {r.baseLegal}</p>}
            <p className="text-xs text-slate-500">Identificado em {a.criadoEm.toLocaleDateString('pt-BR')}{a.dadosDe && ` · dados de ${dia(a.dadosDe)}`}{a.cessouEm && ` · não aparece mais nos dados desde ${dia(a.cessouEm)} (aguarda validação do controlador)`}</p>
            <Evidencias json={a.evidencias} limitacoes={a.limitacoes} />
          </article>
        );
      })}
      <Paginas pg={pg} total={ls.length} tam={TAM} atual={f} />
      <PeDados d={dados} />
    </div>
  );
}
