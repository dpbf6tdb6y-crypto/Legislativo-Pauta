import Link from 'next/link';
import { nivelConfianca } from '@/lib/financas/contratos/texto';
import { idadeDias } from '@/lib/financas/coleta/frescor';
import { NAO_CONFIRMADA } from '@/lib/financas/contratos/conciliacao';
import { carregarVisao, situacaoDados } from '@/lib/financas/contratos/consultas';
import { FONTES_NOVAS } from '@/lib/financas/contratos/dados';
import { divergenciasPncp } from '@/lib/financas/contratos/fontes';
import { pode, veTecnico } from '@/lib/financas/perfis';
import { AbasContratos, BASE, dia, exigirInteligencia, momento, Numero, PeDados, Selo } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import { conferirDocumento } from '../acoes';

export default async function Qualidade() {
  const { s, db } = await exigirInteligencia('Contratos: qualidade dos dados');
  const hoje = new Date();
  const [ls, d, coletas, docs, conferir, ruins, naoRel, totalPncp] = await Promise.all([
    carregarVisao(db, hoje), situacaoDados(db, hoje), db.coleta.findMany({ orderBy: { id: 'desc' }, take: 10 }), db.documentoPublico.groupBy({ by: ['situacao'], where: { fonte: 'pncp' }, _count: { _all: true } }),
    db.documentoPublico.findMany({ where: { fonte: 'pncp', situacao: 'lido', confianca: { in: ['baixa', 'media'] }, conferidoEm: null, contratoId: { not: null } }, select: { id: true, url: true, titulo: true, tipo: true, confianca: true, metodo: true, contratoId: true }, orderBy: { confianca: 'asc' }, take: 20 }),
    db.documentoPublico.findMany({ where: { fonte: 'pncp', situacao: { in: ['falha', 'sem_texto'] } }, select: { id: true, url: true, titulo: true, tipo: true, erro: true, situacao: true }, take: 20 }),
    db.contratoPncp.groupBy({ by: ['vinculoMotivo'], where: { vinculo: 'nao_confirmado' }, _count: { _all: true } }), db.contratoPncp.count(),
  ]);
  const n = (k: string) => ls.filter((l) => l.qualidade.nivel === k).length, motivos = new Map<string, number>();
  for (const l of ls) for (const m of l.qualidade.motivos) { const k = m.replace(/^\d+ /, ''); motivos.set(k, (motivos.get(k) ?? 0) + 1); }
  const div = ls.filter((l) => l.c.pncp).map((l) => ({ c: l.c, ds: divergenciasPncp(l.c, l.c.pncp!, l.c.termos) })).filter((x) => x.ds.length);
  const doc = (k: string) => docs.find((x) => x.situacao === k)?._count._all ?? 0, tecnico = veTecnico(s.perfil);
  return (
    <div className="space-y-3">
      <AbasContratos atual="qualidade" perfil={s.perfil} />
      <h1 className="text-lg font-semibold">Qualidade dos dados</h1>
      <div className="grid gap-2 grid-cols-2 md:grid-cols-5">
        <Numero tom="bom" rotulo="Dados suficientes" valor={n('DADOS SUFICIENTES')} /><Numero tom="atencao" rotulo="Dados parciais" valor={n('DADOS PARCIAIS')} /><Numero tom="grave" rotulo="Dados insuficientes" valor={n('DADOS INSUFICIENTES')} href={`${BASE}/visao-geral?aviso=insuficientes`} />
        <Numero rotulo="Vinculação não confirmada" valor={ls.filter((l) => l.c.conc.situacao === NAO_CONFIRMADA).length} href={`${BASE}/visao-geral?aviso=nao_confirmados`} /><Numero rotulo="Divergências entre fontes" valor={div.length} />
      </div>
      <section className="cartao overflow-x-auto"><h2 className="font-semibold">Fontes consultadas</h2>
        <table className="tabela"><thead><tr><th>Fonte</th><th>Última atualização da fonte</th><th>Última coleta realizada</th><th>Situação</th></tr></thead><tbody>
          {d.fontes.filter((f) => ['contratos', 'empenhos', 'restos', 'despesa'].includes(f.chave)).map((f) => <tr key={f.chave}><td>Portal da Transparência: {f.nome}</td><td>{f.portal || 'não informada'}</td><td>{momento(f.baixadoEm)}</td><td>{!f.baixadoEm ? <Selo tom="neutro">nunca lida</Selo> : idadeDias(f.baixadoEm, hoje) > 2 ? <Selo tom="atencao">atrasada</Selo> : <Selo tom="bom">em dia</Selo>}</td></tr>)}
          {Object.entries(FONTES_NOVAS).map(([k, nome]) => { const f = d.novas.find((x) => x.fonte === k); return <tr key={k}><td>{nome}</td><td>{f?.dadosAte ? `dados até ${dia(f.dadosAte)}` : 'não informada'}</td><td>{momento(f?.ultimoSucesso)}</td><td>{!d.publicasLigadas && !f?.ultimoSucesso ? <Selo tom="neutro">coleta desligada</Selo> : f?.falhasSeguidas ? <Selo tom="grave">fora do ar há {f.falhasSeguidas} tentativa(s)</Selo> : !f?.ultimoSucesso ? <Selo tom="neutro">nunca lida</Selo> : idadeDias(f.ultimoSucesso, hoje) > 2 ? <Selo tom="atencao">atrasada</Selo> : <Selo tom="bom">em dia</Selo>}{tecnico && f?.erro && <div className="text-xs">{f.erro}</div>}</td></tr>; })}
        </tbody></table>
        {!d.publicasLigadas && <p className="text-xs text-slate-500 mt-1">A coleta do PNCP, das sanções e dos documentos começa desligada. O administrador liga em Chaves e perfis.</p>}
      </section>
      <section className="cartao overflow-x-auto"><h2 className="font-semibold">Cobertura por ano</h2>
        <table className="tabela"><thead><tr><th>Ano</th><th className="n">Contratos</th><th className="n">Páginas de contrato lidas</th><th className="n">Empenhos no portal</th><th className="n">Empenhos guardados</th><th>Situação</th></tr></thead><tbody>
          {d.cobertura.map((x) => <tr key={x.ano}><td>{x.ano}</td><td className="n">{x.contratos}</td><td className="n">{x.paginasLidas}</td><td className="n">{x.total ?? '—'}</td><td className="n">{x.guardados}</td><td>{x.corrente ? <Selo tom="neutro">ano corrente, lido toda noite</Selo> : x.completo ? <Selo tom="bom">completo</Selo> : x.guardados ? <Selo tom="atencao">em carga</Selo> : <Selo tom="grave">ainda não lido</Selo>}</td></tr>)}
        </tbody></table>
        <p className="text-xs text-slate-500 mt-1">A coleta da noite lê os anos anteriores aos poucos, do mais recente para o mais antigo, até completar. Cada empenho vem com as liquidações e os pagamentos dele.</p>
      </section>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="cartao"><h2 className="font-semibold">O que falta nos contratos</h2><ul className="text-sm">{[...motivos].sort((a, b) => b[1] - a[1]).map(([k, q]) => <li key={k} className="flex justify-between border-b border-slate-100 py-1"><span>{k}</span><b>{q}</b></li>)}</ul></section>
        <section className="cartao"><h2 className="font-semibold">Documentos públicos</h2><p className="text-sm">{doc('lido')} lidos · {doc('listado')} aguardando leitura · {doc('sem_texto')} sem texto legível · {doc('falha')} não baixados</p>
          <h2 className="font-semibold mt-3">Registros do PNCP sem relação confirmada</h2>{totalPncp ? <ul className="text-sm">{naoRel.map((x) => <li key={x.vinculoMotivo} className="flex justify-between border-b border-slate-100 py-1"><span>{x.vinculoMotivo || 'ainda não analisado'}</span><b>{x._count._all}</b></li>)}</ul> : <p className="text-sm text-slate-500">PNCP ainda não lido.</p>}
          <h2 className="font-semibold mt-3">Últimas coletas do portal</h2><ul className="text-xs">{coletas.map((c) => <li key={c.id}>{momento(c.inicio)}: {c.status === 'ok' ? 'terminou bem' : c.status === 'divergencia' ? 'terminou com diferença entre totais' : c.status === 'rodando' ? 'em andamento' : 'com falha'}</li>)}</ul></section>
      </div>
      {div.length > 0 && <section className="cartao overflow-x-auto"><h2 className="font-semibold">Divergências entre o portal e o PNCP</h2><table className="tabela !text-xs"><thead><tr><th>Contrato</th><th>Dado</th><th>Portal</th><th>PNCP</th></tr></thead><tbody>{div.slice(0, 50).flatMap(({ c, ds }) => ds.map((x) => <tr key={`${c.id}${x.campo}`}><td><Link className="text-emerald-700 hover:underline" href={`${BASE}/${c.id}`}>{c.numero}/{c.ano}</Link></td><td>{x.campo}</td><td>{x.portal}</td><td>{x.pncp}</td></tr>))}</tbody></table>{div.length > 50 && <p className="text-xs">e mais {div.length - 50} contrato(s).</p>}</section>}
      {conferir.length > 0 && <section className="cartao"><h2 className="font-semibold">Leituras automáticas para conferir</h2><ul className="text-sm divide-y">{conferir.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-2 py-1"><a className="text-emerald-700 hover:underline" href={x.url} target="_blank" rel="noreferrer">{x.titulo || x.tipo}</a><Selo tom={x.confianca === 'baixa' ? 'grave' : 'atencao'}>confiança {nivelConfianca(x.confianca)}{x.metodo === 'ocr' ? ', lido de imagem' : ''}</Selo><Link className="text-xs text-emerald-700 hover:underline" href={`${BASE}/${x.contratoId}`}>ver o que foi lido</Link>{pode(s.perfil, 'apontamentos_classificar') && <form action={conferirDocumento}><input type="hidden" name="id" value={x.id} /><button className="btn-sec">Marcar como conferido</button></form>}</li>)}</ul></section>}
      {ruins.length > 0 && <section className="cartao"><h2 className="font-semibold">Documentos indisponíveis</h2><ul className="text-sm">{ruins.map((x) => <li key={x.id}><a className="text-emerald-700 hover:underline" href={x.url} target="_blank" rel="noreferrer">{x.titulo || x.tipo}</a>: {x.situacao === 'falha' ? 'não foi possível baixar' : x.erro}</li>)}</ul></section>}
      <PeDados d={d} />
    </div>
  );
}
