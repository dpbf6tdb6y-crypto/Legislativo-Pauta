import Link from 'next/link';
import { brl, brlCurto, pct } from '@/lib/financas/dinheiro';
import { REGRAS } from '@/lib/financas/regras/motor';
import { pode } from '@/lib/financas/perfis';
import { apontamentosLigados, carregarVisao, emAberto, filtrarVisao, REGRAS_FINANCEIRAS, situacaoDados, totaisVisao, type FiltroContratos } from '@/lib/financas/contratos/consultas';
import { ultimaComparacao } from '@/lib/financas/contratos/dados';
import { AbasContratos, BASE, dia, exigirInteligencia, LegendaSemaforo, montarHref, Numero, Paginas, PeDados, Selo, SeloQualidade, SeloVinculo } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import FormFiltros from '@/app/dashboard/fazenda/_componentes/FormFiltros';

const TAM = 50;
const AVISOS: Record<string, string> = { alertas: 'com alertas', incompletos: 'com dados incompletos', insuficientes: 'com dados insuficientes', vencendo: 'que vencem em até 90 dias', nao_confirmados: 'com vinculação não confirmada' };

export default async function VisaoGeral({ searchParams }: { searchParams: FiltroContratos & { pg?: string } }) {
  const { pg: pgTxt, ...f } = searchParams;
  const { s, db } = await exigirInteligencia('Contratos: visão geral', JSON.stringify(f));
  const hoje = new Date(), pg = Math.max(1, Number(pgTxt) || 1), veAps = pode(s.perfil, 'apontamentos');
  const [linhas, dados, avaliado, aps, pares] = await Promise.all([carregarVisao(db, hoje), situacaoDados(db, hoje), db.regra.count({ where: { codigo: { startsWith: 'IC' }, estado: 'aprovada' } }), apontamentosLigados(db, hoje), db.semelhancaContrato.count({ where: { classificacao: 'sobreposicao', revisao: '', ultimaVezEm: await ultimaComparacao(db) } })]);
  const ls = filtrarVisao(linhas, f, hoje), t = totaisVisao(ls, hoje);
  const op = (g: (l: (typeof linhas)[number]) => string | null) => [...new Set(linhas.map(g).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const abertos = aps.filter(emAberto), secDe = new Map(linhas.map((l) => [l.c.id, l.c.secretaria]));
  const porSec = new Map<string, number>();
  for (const a of abertos) { const k = (a.contratoId && secDe.get(a.contratoId)) || 'Secretaria não identificada'; porSec.set(k, (porSec.get(k) ?? 0) + 1); }
  const financeiros = abertos.filter((a) => REGRAS_FINANCEIRAS.includes(a.regraCodigo)).length;
  const atrasadas = dados.fontes.filter((x) => x.diaria && (!x.baixadoEm || hoje.getTime() - x.baixadoEm.getTime() > 2 * 86400000)).length + dados.novas.filter((n) => n.falhasSeguidas > 0).length;
  const href = (m: Partial<FiltroContratos>) => montarHref(f as Record<string, string>, m as Record<string, string>);
  const regras = REGRAS.filter((r) => aps.some((a) => a.regraCodigo === r.codigo));
  const lista = [...ls].sort((a, b) => b.aps.length - a.aps.length || (b.c.valorAtual > a.c.valorAtual ? 1 : -1)).slice((pg - 1) * TAM, pg * TAM);
  const escolha = (nome: keyof FiltroContratos, rotulo: string, ops: [string, string][]) => (
    <label className="text-xs">{rotulo}<select name={nome} defaultValue={f[nome] ?? ''} className="campo block py-1 max-w-[14rem]"><option value="">Todos</option>{ops.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></label>
  );
  return (
    <div className="space-y-3">
      <AbasContratos atual="visao-geral" perfil={s.perfil} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Visão geral dos contratos</h1>
        <a className="btn-sec" href={`${BASE}/exportar${href({})}`}>Baixar em Excel</a>
        <Link className="btn-sec" href="?">Limpar filtros</Link>
      </div>
      <FormFiltros>
        <div className="cartao flex flex-wrap items-end gap-2">
          {escolha('exercicio', 'Exercício', op((l) => String(l.c.ano)).reverse().map((x) => [x, x]))}
          {escolha('secretaria', 'Secretaria', [['__sem', 'Não identificada'], ...op((l) => l.c.secretaria).map((x): [string, string] => [x, x])])}
          <label className="text-xs">Fornecedor<input name="fornecedor" defaultValue={f.fornecedor ?? ''} placeholder="nome ou CNPJ" className="campo block py-1" /></label>
          {escolha('modalidade', 'Modalidade', op((l) => l.c.modalidade).map((x) => [x, x]))}
          {escolha('situacao', 'Situação', [['vigentes', 'Vigentes'], ['encerrados', 'Encerrados'], ...op((l) => l.c.situacao).map((x): [string, string] => [x, x])])}
          {escolha('gravidade', 'Gravidade', [['grave', 'Grave'], ['atencao', 'Atenção']])}
          {escolha('risco', 'Tipo de risco', regras.map((r) => [r.codigo, `${r.codigo} · ${r.titulo}`]))}
          {f.aviso && <input type="hidden" name="aviso" value={f.aviso} />}
          <button className="btn-sec">Filtrar</button>
        </div>
      </FormFiltros>
      {f.aviso && AVISOS[f.aviso] && <p className="text-sm">Mostrando só contratos {AVISOS[f.aviso]}. <Link className="text-emerald-700 hover:underline" href={href({ aviso: undefined })}>Tirar este filtro</Link></p>}

      <div className="grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-6">
        <Numero rotulo="Contratos monitorados" valor={t.total} />
        <Numero rotulo="Vigentes" valor={t.vigentes} href={href({ situacao: 'vigentes' })} />
        <Numero rotulo="Encerrados" valor={t.encerrados} href={href({ situacao: 'encerrados' })} />
        <Numero rotulo="Vencem em até 90 dias" valor={t.vencendo} href={href({ aviso: 'vencendo' })} />
        <Numero rotulo="Com alertas" valor={t.comAlertas} href={href({ aviso: 'alertas' })} />
        <Numero rotulo="Com dados incompletos" valor={t.incompletos} href={href({ aviso: 'incompletos' })} />
        <Numero rotulo="Valor contratado" valor={brlCurto(t.contratado)} title={brl(t.contratado)} nota="soma dos valores iniciais" />
        <Numero rotulo="Valor atualizado" valor={brlCurto(t.atualizado)} title={brl(t.atualizado)} nota="soma dos itens na página do contrato" />
        <Numero rotulo="Empenhado" valor={brlCurto(t.empenhado)} title={brl(t.empenhado)} nota={`${t.vinculoConfirmado} contrato(s) com vínculo confirmado`} />
        <Numero rotulo="Liquidado" valor={brlCurto(t.liquidado)} title={brl(t.liquidado)} nota={`${pct(t.liquidado, t.empenhado)} do empenhado`} />
        <Numero rotulo="Pago" valor={brlCurto(t.pago)} title={brl(t.pago)} nota="com os descontos lidos" />
        <Numero rotulo="Vinculação não confirmada" valor={t.naoConfirmados} nota="fora dos totais acima" href={href({ aviso: 'nao_confirmados' })} />
      </div>

      {veAps && (
        <section className="cartao">
          <h2 className="font-semibold mb-2">Painel do controle preventivo <span className="font-normal text-xs text-slate-500">(todos os contratos, sem os filtros acima)</span></h2>
          <div className="grid gap-2 grid-cols-2 md:grid-cols-4 xl:grid-cols-7">
            <Numero tom="grave" rotulo="Alertas graves" valor={abertos.filter((a) => a.gravidade === 'grave').length} href={`${BASE}/auditoria?gravidade=grave`} />
            <Numero tom="atencao" rotulo="Alertas de atenção" valor={abertos.filter((a) => a.gravidade !== 'grave').length} href={`${BASE}/auditoria?gravidade=atencao`} />
            <Numero tom="bom" rotulo="Resolvidos" valor={aps.filter((a) => a.fase === 'resolvido').length} href={`${BASE}/auditoria?fase=resolvido`} />
            <Numero rotulo="Prazo vencido" valor={abertos.filter((a) => a.vencido).length} href={`${BASE}/auditoria?fase=vencidos`} />
            <Numero rotulo="Possíveis sobreposições" valor={pares} nota="a revisar" href={`${BASE}/semelhantes?classe=sobreposicao`} />
            <Numero rotulo="Inconsistências financeiras" valor={financeiros} nota="possíveis, a conferir" href={`${BASE}/auditoria?grupo=financeiro`} />
            <Numero rotulo="Fontes desatualizadas" valor={atrasadas} href={`${BASE}/qualidade`} />
          </div>
          {porSec.size > 0 && (
            <div className="mt-3 text-sm"><h3 className="text-xs text-slate-500">Secretarias com mais apontamentos em aberto</h3>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">{[...porSec].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => <li key={k}><Link className="text-emerald-700 hover:underline" href={`${BASE}/auditoria?secretaria=${encodeURIComponent(k)}`}>{k}</Link>: <b>{n}</b></li>)}</ul></div>
          )}
          {!aps.length && <p className="text-sm text-slate-500 mt-2">Nenhum apontamento gravado. As regras novas só geram apontamento depois de aprovadas pelo controlador na tela <Link className="text-emerald-700 hover:underline" href="/dashboard/fazenda/regras">Regras de conferência</Link>.</p>}
        </section>
      )}

      <LegendaSemaforo />
      <div className="cartao overflow-x-auto p-0">
        <table className="tabela !text-xs min-w-[1000px]">
          <thead><tr><th>Contrato</th><th>Fornecedor</th><th>Secretaria</th><th>Objeto</th><th>Vigência</th><th className="n">Atualizado</th><th className="n">Empenhado</th><th className="n">Pago</th><th>Alertas</th><th>Dados</th></tr></thead>
          <tbody>
            {!lista.length && <tr><td colSpan={10} className="text-center text-slate-500 py-6">Nenhum contrato com esses filtros.</td></tr>}
            {lista.map(({ c, aps: as, qualidade }) => {
              const conf = c.conc.situacao === 'confirmada', graves = as.filter((a) => a.gravidade === 'grave').length;
              return (
                <tr key={c.id}>
                  <td className="whitespace-nowrap"><Link className="text-emerald-700 hover:underline" href={`${BASE}/${c.id}`}>{c.numero}/{c.ano}</Link><div className="text-slate-500">{c.situacao}</div></td>
                  <td>{c.fornecedorDoc ? <Link className="hover:underline" href={`${BASE}/fornecedores?contrato=${c.id}`}>{c.fornecedorNome}</Link> : c.fornecedorNome}</td>
                  <td>{c.secretaria ?? '—'}</td><td>{c.objeto.slice(0, 140)}{c.objeto.length > 140 ? '…' : ''}<div className="text-slate-500">{c.categoria}</div></td>
                  <td className="whitespace-nowrap">{dia(c.inicio)}<div>a {dia(c.fim)}</div></td><td className="n">{brl(c.valorAtual)}</td>
                  <td className="n">{conf ? brl(c.conc.confirmado.empenhado) : '—'}</td><td className="n">{conf ? brl(c.conc.confirmado.pago) : '—'}{!conf && <div className="whitespace-normal font-normal text-left"><SeloVinculo s={c.conc.situacao} /></div>}</td>
                  <td>{as.length ? <Selo tom={graves ? 'grave' : 'atencao'}>{as.length}{graves ? ` (${graves} grave)` : ''}</Selo> : avaliado && qualidade.nivel !== 'DADOS INSUFICIENTES' ? <Selo tom="bom">sem alerta</Selo> : <Selo tom="neutro">não avaliado</Selo>}</td><td><SeloQualidade q={qualidade} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Paginas pg={pg} total={ls.length} tam={TAM} atual={f as Record<string, string>} />
      <PeDados d={dados} />
    </div>
  );
}
