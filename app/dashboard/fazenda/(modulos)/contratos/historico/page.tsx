import Link from 'next/link';
import { situacaoDados } from '@/lib/financas/contratos/consultas';
import { pode } from '@/lib/financas/perfis';
import { AbasContratos, BASE, exigirInteligencia, Paginas, PeDados } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import TabelaHistorico from '@/app/dashboard/fazenda/_componentes/TabelaHistorico';

const TAM = 100;
const ENT: Record<string, string> = { contrato: 'Contratos do portal', empenho: 'Empenhos, liquidações e pagamentos', pncp: 'Contratos do PNCP', termo: 'Termos aditivos', documento: 'Documentos', apontamento: 'Apontamentos', vinculo: 'Decisões sobre vínculo', semelhanca: 'Revisões de semelhança' };

export default async function Historico({ searchParams: f }: { searchParams: { entidade?: string; tipo?: string; pg?: string } }) {
  const { s, db } = await exigirInteligencia('Contratos: histórico', JSON.stringify(f));
  const veAps = pode(s.perfil, 'apontamentos'), pg = Math.max(1, Number(f.pg) || 1);
  const where = { AND: [veAps ? {} : { entidade: { not: 'apontamento' } }, f.entidade ? { entidade: f.entidade } : {}, f.tipo ? { tipo: f.tipo } : {}] };
  const desde = new Date(); desde.setUTCMonth(desde.getUTCMonth() - 11, 1); desde.setUTCHours(0, 0, 0, 0);
  const [total, linhas, dados, meses, aps] = await Promise.all([
    db.alteracaoRegistro.count({ where }), db.alteracaoRegistro.findMany({ where, orderBy: { id: 'desc' }, skip: (pg - 1) * TAM, take: TAM }), situacaoDados(db),
    db.alteracaoRegistro.findMany({ where: { AND: [where, { identificadaEm: { gte: desde } }] }, select: { identificadaEm: true } }), veAps ? db.apontamento.findMany({ where: { criadoEm: { gte: desde } }, select: { criadoEm: true, cessouEm: true } }) : [],
  ]);
  const mes = (d: Date) => d.toISOString().slice(0, 7), eixo = Array.from({ length: 12 }, (_, i) => mes(new Date(Date.UTC(desde.getUTCFullYear(), desde.getUTCMonth() + i, 1))));
  const cont = (ds: Date[]) => { const m = new Map<string, number>(); for (const d of ds) m.set(mes(d), (m.get(mes(d)) ?? 0) + 1); return m; };
  const mud = cont(meses.map((x) => x.identificadaEm)), nov = cont(aps.map((x) => x.criadoEm)), ces = cont(aps.flatMap((x) => (x.cessouEm ? [x.cessouEm] : [])));
  const cs = new Map((await db.contrato.findMany({ where: { id: { in: [...new Set(linhas.map((l) => l.contratoId).filter((x): x is number => !!x))] } }, select: { id: true, numero: true, ano: true } })).map((c) => [c.id, `${c.numero}/${c.ano}`]));
  return (
    <div className="space-y-3">
      <AbasContratos atual="historico" perfil={s.perfil} />
      <h1 className="text-lg font-semibold">Histórico e evolução</h1>
      <p className="text-sm text-slate-600">O que mudou nas fontes entre uma coleta e outra. As linhas não se apagam nem se alteram. O histórico começa na primeira coleta feita com esta função: o que mudou antes dela não aparece.</p>
      <section className="cartao overflow-x-auto"><h2 className="font-semibold">Últimos 12 meses</h2><table className="tabela !text-xs"><thead><tr><th>Mês</th>{eixo.map((m) => <th key={m} className="n">{m.slice(5)}/{m.slice(2, 4)}</th>)}</tr></thead><tbody>
        <tr><td>Mudanças registradas</td>{eixo.map((m) => <td key={m} className="n">{mud.get(m) ?? 0}</td>)}</tr>
        {veAps && <><tr><td>Apontamentos novos</td>{eixo.map((m) => <td key={m} className="n">{nov.get(m) ?? 0}</td>)}</tr><tr><td>Deixaram de aparecer</td>{eixo.map((m) => <td key={m} className="n">{ces.get(m) ?? 0}</td>)}</tr></>}
      </tbody></table></section>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="text-xs">O que mudou<select name="entidade" defaultValue={f.entidade ?? ''} className="campo block py-1"><option value="">Tudo</option>{Object.entries(ENT).filter(([k]) => veAps || k !== 'apontamento').map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></label>
        <label className="text-xs">Tipo<select name="tipo" defaultValue={f.tipo ?? ''} className="campo block py-1"><option value="">Todos</option><option value="novo">Novo</option><option value="alterado">Alterado</option><option value="sumiu">Saiu da fonte</option><option value="voltou">Voltou</option></select></label>
        <button className="btn-sec">Filtrar</button><Link className="btn-sec" href={`${BASE}/historico`}>Limpar</Link>
      </form>
      <TabelaHistorico linhas={linhas} contratos={cs} />
      <Paginas pg={pg} total={total} tam={TAM} atual={f} />
      <PeDados d={dados} />
    </div>
  );
}
