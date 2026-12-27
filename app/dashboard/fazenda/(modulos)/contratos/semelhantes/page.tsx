import Link from 'next/link';
import { brl } from '@/lib/financas/dinheiro';
import { pode } from '@/lib/financas/perfis';
import { situacaoDados } from '@/lib/financas/contratos/consultas';
import { carregarContratos, ultimaComparacao, type ContratoCompleto } from '@/lib/financas/contratos/dados';
import { diasEmComum, ROTULO_SEMELHANCA, type Classificacao } from '@/lib/financas/contratos/semelhanca';
import { docVisivel, unidadesCitadas } from '@/lib/financas/contratos/texto';
import { AbasContratos, BASE, dia, exigirInteligencia, montarHref, Paginas, PeDados, Selo } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import { revisarSemelhanca } from '../acoes';

const TAM = 15;
const TOM = { sobreposicao: 'atencao', conferencia: 'neutro', insuficiente: 'neutro', justificavel: 'bom' } as const;

export default async function Semelhantes({ searchParams }: { searchParams: { classe?: string; contrato?: string; pg?: string } }) {
  const pg = Math.max(1, Number(searchParams.pg) || 1), hoje = new Date();
  const { s, db } = await exigirInteligencia('Contratos semelhantes', `classe=${searchParams.classe ?? ''} contrato=${searchParams.contrato ?? ''}`);
  const id = Number(searchParams.contrato) || null, ultima = await ultimaComparacao(db);
  // pares que deixaram de aparecer na última comparação continuam no banco, mas não na lista
  const onde = { ultimaVezEm: ultima, ...(id ? { OR: [{ contratoAId: id }, { contratoBId: id }] } : {}) };
  const grupos = await db.semelhancaContrato.groupBy({ by: ['classificacao', 'revisao'], where: onde, _count: { _all: true } });
  const n = (k: string) => grupos.filter((g) => (k === 'todas' ? true : k === 'justificavel' ? g.revisao === 'justificavel' : g.classificacao === k && g.revisao !== 'justificavel')).reduce((t, g) => t + g._count._all, 0);
  const classe = searchParams.classe ?? (searchParams.contrato ? 'todas' : n('sobreposicao') ? 'sobreposicao' : 'conferencia');
  const where = { ...onde, ...(classe === 'justificavel' ? { revisao: 'justificavel' } : classe === 'todas' ? {} : { classificacao: classe, revisao: { not: 'justificavel' } }) };
  // lotes da mesma licitação são o caso mais comum e o menos preocupante: ficam no fim
  const lotes = (x: { sinais: string }) => Number(x.sinais.includes('mesma licitação'));
  const pares = (await db.semelhancaContrato.findMany({ where, orderBy: [{ textoBp: 'desc' }, { id: 'asc' }] })).sort((a, b) => lotes(a) - lotes(b)).slice((pg - 1) * TAM, pg * TAM);
  const cs = new Map((await carregarContratos(db, hoje, { ids: [...new Set(pares.flatMap((p) => [p.contratoAId, p.contratoBId]))] })).map((c) => [c.id, c]));
  const comprasDe = [...new Set([...cs.values()].map((c) => c.pncp?.numeroCompra).filter((x): x is string => !!x))];
  const itens = comprasDe.length ? await db.itemContratacao.findMany({ where: { numeroCompra: { in: comprasDe } }, orderBy: { item: 'asc' } }) : [];
  const dados = await situacaoDados(db, hoje), podeRevisar = pode(s.perfil, 'apontamentos_classificar');
  const qtd = (c: ContratoCompleto) => { const l = itens.filter((i) => i.numeroCompra === c.pncp?.numeroCompra && (!i.fornecedorDoc || i.fornecedorDoc === c.fornecedorDoc)); return l.length ? l.slice(0, 5).map((i) => `${i.quantidade} ${i.unidade} a R$ ${i.valorUnitario}: ${i.descricao.slice(0, 60)}`).join('\n') + (l.length > 5 ? `\n… e mais ${l.length - 5}` : '') : 'não publicados ou não coletados'; };
  const LINHAS: [string, (c: ContratoCompleto) => string][] = [
    ['Fornecedor', (c) => `${c.fornecedorNome} · ${docVisivel(c.fornecedorDoc)}`], ['Objeto', (c) => c.objeto], ['Categoria', (c) => c.categoria], ['Secretaria', (c) => c.secretaria ?? 'não identificada'], ['Unidades citadas', (c) => unidadesCitadas(c.objeto).join(', ') || 'nenhuma'],
    ['Vigência', (c) => `${dia(c.inicio)} a ${dia(c.fim)} (${c.situacao})`], ['Valor atual', (c) => brl(c.valorAtual)], ['Quantitativos e preços', qtd], ['Processo e edital', (c) => [c.processo, c.edital].filter(Boolean).join(' · ') || 'não informados'], ['Modalidade', (c) => c.modalidade || 'não informada'],
  ];
  return (
    <div className="space-y-3">
      <AbasContratos atual="semelhantes" perfil={s.perfil} />
      <h1 className="text-lg font-semibold">Contratos semelhantes{id ? ' a este contrato' : ''}</h1>
      <p className="text-sm text-slate-600">A comparação usa o texto do objeto, as datas, a secretaria e as unidades citadas. Semelhança não é irregularidade: um contrato pode completar o outro. Quem conclui é uma pessoa.</p>
      <div className="flex flex-wrap gap-2">
        {(['sobreposicao', 'conferencia', 'insuficiente', 'justificavel', 'todas'] as const).map((k) => <Link key={k} href={montarHref(searchParams, { classe: k, pg: undefined })} aria-current={k === classe ? 'page' : undefined} className={k === classe ? 'btn' : 'btn-sec'}>{k === 'todas' ? 'Todas' : ROTULO_SEMELHANCA[k]} ({n(k)})</Link>)}
      </div>
      {!pares.length && <div className="cartao text-sm text-slate-500">{ultima.getTime() ? 'Nenhum par nesta classificação.' : 'A comparação ainda não rodou: ela é feita na coleta da noite.'}</div>}
      {pares.map((p) => {
        const a = cs.get(p.contratoAId), b = cs.get(p.contratoBId);
        if (!a || !b) return null;
        const k = (p.revisao === 'justificavel' ? 'justificavel' : p.classificacao) as Classificacao | 'justificavel', dif = a.valorAtual > b.valorAtual ? a.valorAtual - b.valorAtual : b.valorAtual - a.valorAtual;
        return (
          <article key={p.id} className="cartao text-sm">
            <div className="flex flex-wrap items-center gap-2"><Selo tom={TOM[k]}>{ROTULO_SEMELHANCA[k]}</Selo><b>Objetos {Math.round(p.textoBp / 100)}% semelhantes</b><span className="text-slate-500">{diasEmComum(a, b) ?? '?'} dias em comum · diferença de {brl(dif)}</span></div>
            <ul className="list-disc pl-5 text-xs my-2">{(JSON.parse(p.sinais) as string[]).map((x) => <li key={x}>{x}</li>)}</ul>
            <div className="overflow-x-auto"><table className="tabela !text-xs table-fixed min-w-[640px]">
              <thead><tr><th className="w-36">Dado</th>{[a, b].map((c) => <th key={c.id}><Link className="text-emerald-700 hover:underline" href={`${BASE}/${c.id}`}>Contrato {c.numero}/{c.ano}</Link></th>)}</tr></thead>
              <tbody>{LINHAS.map(([r, f]) => { const x = f(a), y = f(b); return <tr key={r}><td className="text-slate-500">{r}</td>{[x, y].map((v, i) => <td key={i} className={`whitespace-pre-line break-words ${x === y && !/^não|^nenhuma/.test(x) ? 'bg-amber-50' : ''}`}>{v}</td>)}</tr>; })}</tbody>
            </table></div>
            <p className="text-xs text-slate-500 mt-1">Fundo amarelo: dado igual nos dois contratos.</p>
            {p.revisaoPor && <p className="text-xs mt-1">Revisado por {p.revisaoPor} em {p.revisaoEm?.toLocaleDateString('pt-BR')}: {p.revisaoTexto}</p>}
            {podeRevisar && (
              <form action={revisarSemelhanca} className="flex flex-wrap items-end gap-2 mt-2">
                <input type="hidden" name="id" value={p.id} />
                <label className="text-xs">Conclusão e documento que comprova<input name="texto" required minLength={15} className="campo block w-96 max-w-full" placeholder="Ex.: termo de referência, item 3: atendem escolas diferentes" /></label>
                <button name="revisao" value="justificavel" className="btn-sec">Semelhança justificada</button><button name="revisao" value="mantida" className="btn-sec">Manter para conferência</button>
              </form>
            )}
          </article>
        );
      })}
      <Paginas pg={pg} total={n(classe)} tam={TAM} atual={searchParams} />
      <PeDados d={dados} extra={['A comparação lê só o que está escrito no objeto. Objetos resumidos demais no portal ficam de fora.']} />
    </div>
  );
}
