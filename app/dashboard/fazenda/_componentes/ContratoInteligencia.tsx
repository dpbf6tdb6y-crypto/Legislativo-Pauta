// Parte nova do detalhe do contrato: conciliação, termos, documentos, preços, alertas, semelhantes, histórico e fontes.
import Link from 'next/link';
import { nivelConfianca } from '@/lib/financas/contratos/texto';
import type { DbPrefeitura } from '@/lib/financas/db';
import { brl } from '@/lib/financas/dinheiro';
import { pode } from '@/lib/financas/perfis';
import { carregarContrato, emAberto } from '@/lib/financas/contratos/consultas';
import { NAO_CONFIRMADA, valorPorTermos, type Somas } from '@/lib/financas/contratos/conciliacao';
import { ROTULO_DOCUMENTO } from '@/lib/financas/contratos/qualidade';
import { ROTULO_SEMELHANCA } from '@/lib/financas/contratos/semelhanca';
import type { Campo } from '@/lib/financas/contratos/documentos';
import { conferirDocumento, decidirVinculo, registrarDocumento } from '@/app/dashboard/fazenda/(modulos)/contratos/acoes';
import { BASE, dia, Evidencias, momento, PeDados, Selo, SeloQualidade, SeloVinculo } from './ContratosBase';
import TabelaHistorico from './TabelaHistorico';

const ROT = { ...ROTULO_DOCUMENTO, inexistente: 'Comprovadamente inexistente' };
const TOM_DOC = { encontrado: 'bom', incompleto: 'atencao', nao_localizado: 'atencao', nao_verificavel: 'neutro', inexistente: 'grave' } as const;
const SIT_DOC: Record<string, string> = { listado: 'aguardando leitura', lido: 'lido', sem_texto: 'sem texto legível', falha: 'não baixado' };

export default async function ContratoInteligencia({ db, id, perfil }: { db: DbPrefeitura; id: number; perfil: string }) {
  const x = await carregarContrato(db, id);
  if (!x) return null;
  const { c, dados } = x, r = c.conc, t = valorPorTermos(c.valorInicial, c.termos), decide = pode(perfil, 'apontamentos_classificar');
  const incertos = c.empenhos.filter((e) => e.certeza !== 'alta'), certos = c.empenhos.filter((e) => e.certeza === 'alta');
  const outros = new Map((await db.contrato.findMany({ where: { id: { in: x.pares.map((p) => (p.contratoAId === id ? p.contratoBId : p.contratoAId)) } }, select: { id: true, numero: true, ano: true, fornecedorNome: true } })).map((o) => [o.id, o]));
  const itensPortal = await db.itemContrato.findMany({ where: { contratoId: id }, orderBy: { totalAtual: 'desc' }, take: 100 });
  const itens = c.pncp?.numeroCompra ? await db.itemContratacao.findMany({ where: { numeroCompra: c.pncp.numeroCompra, OR: [{ fornecedorDoc: c.fornecedorDoc }, { fornecedorDoc: '' }] }, orderBy: { item: 'asc' }, take: 100 }) : [];
  const linha = (rotulo: string, s: Somas) => <tr key={rotulo}><td>{rotulo}</td><td className="n">{s.empenhos}</td><td className="n">{brl(s.empenhadoBruto)}</td><td className="n">{brl(s.anulado)}</td><td className="n">{brl(s.empenhado)}</td><td className="n">{brl(s.liquidado)}</td><td className="n">{brl(s.pagoLiquido)}</td><td className="n">{brl(s.retido)}</td><td className="n"><b>{brl(s.pago)}</b></td></tr>;
  const Vinculo = ({ emp, conf }: { emp: (typeof c.empenhos)[number]; conf: boolean }) => (
    <form action={decidirVinculo} className="flex flex-wrap gap-1">
      <input type="hidden" name="contratoId" value={id} /><input type="hidden" name="empenhoId" value={emp.id} />
      <input name="texto" required minLength={15} aria-label={`Prova do vínculo do empenho ${emp.numero}`} placeholder="o que comprova" className="campo !text-xs py-1 w-44" />
      {!conf && <button name="decisao" value="confirmado" className="btn-sec !text-xs">É deste contrato</button>}<button name="decisao" value="recusado" className="btn-sec !text-xs">Não é</button>
    </form>
  );
  return (
    <div className="space-y-4">
      <section className="cartao overflow-x-auto">
        <div className="flex flex-wrap items-center gap-2 mb-2"><h2 className="font-semibold mr-auto">Conciliação financeira</h2><SeloVinculo s={r.situacao} /><SeloQualidade q={x.qualidade} /></div>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-4 text-sm mb-3">
          <div><div className="text-xs text-slate-500">Valor original</div>{brl(c.valorInicial)}</div><div><div className="text-xs text-slate-500">Valor atualizado</div>{brl(c.valorAtual)}<div className="text-xs text-slate-500">{c.valorPelosItens ? 'soma dos itens na página do contrato' : 'valor da lista do portal'}</div></div>
          <div><div className="text-xs text-slate-500">Saldo contratual estimado</div>{r.situacao === 'confirmada' && r.saldoContratual !== null ? brl(r.saldoContratual) : 'não calculado'}</div>
          <div><div className="text-xs text-slate-500">Saldo de empenhos / a pagar</div>{r.situacao === 'confirmada' ? `${brl(r.saldoEmpenhos)} / ${brl(r.pendentePagamento)}` : 'não calculado'}</div>
        </div>
        {r.situacao === 'confirmada' ? (
          <table className="tabela !text-xs min-w-[800px]"><thead><tr><th>Exercício</th><th className="n">Empenhos</th><th className="n">Empenhado bruto</th><th className="n">Anulado</th><th className="n">Empenhado</th><th className="n">Liquidado</th><th className="n">Pago líquido</th><th className="n">Descontos</th><th className="n">Pago</th></tr></thead><tbody>{r.porAno.map((a) => linha(String(a.ano), a.somas))}{r.porAno.length > 1 && linha('Total', r.confirmado)}</tbody></table>
        ) : <p className="text-sm">{r.situacao === NAO_CONFIRMADA ? <><b>{NAO_CONFIRMADA}.</b> Há empenhos do mesmo fornecedor no período, mas nada prova que são deste contrato. Por isso eles não entram nas contas.</> : 'Nenhum empenho identificado para este contrato nas fontes coletadas.'}</p>}
        {x.qualidade.motivos.length > 0 && <p className="text-xs mt-2">Falta para dados suficientes: {x.qualidade.motivos.join('; ')}.</p>}
        {r.limitacoes.length > 0 && <ul className="list-disc pl-5 text-xs text-slate-600 mt-1">{r.limitacoes.map((l) => <li key={l}>{l}</li>)}</ul>}
        <p className="text-xs text-slate-500 mt-1">Pago não comprova que o serviço foi executado. Os valores da linha do tempo acima incluem também os empenhos de certeza média.</p>
        {incertos.length > 0 && <details className="mt-2" open={incertos.length <= 5}><summary className="cursor-pointer text-sm text-emerald-700">{incertos.length} empenho(s) a confirmar</summary><table className="tabela !text-xs"><thead><tr><th>Empenho</th><th>Data</th><th className="n">Valor</th><th>Histórico</th><th>Por que apareceu</th>{decide && <th>Decidir</th>}</tr></thead><tbody>{incertos.map((e) => <tr key={e.id}><td>{e.numero}</td><td>{dia(e.data)}</td><td className="n">{brl(e.valor - e.anulado)}</td><td>{e.descricao.slice(0, 220)}</td><td>{e.motivo}</td>{decide && <td><Vinculo emp={e} conf={false} /></td>}</tr>)}</tbody></table></details>}
        {certos.length > 0 && <details className="mt-2"><summary className="cursor-pointer text-sm text-emerald-700">Por que os {certos.length} empenho(s) foram vinculados</summary><table className="tabela !text-xs"><tbody>{certos.map((e) => <tr key={e.id}><td>{e.numero}</td><td>{e.tipo}</td><td>{e.motivo}</td>{decide && <td><Vinculo emp={e} conf /></td>}</tr>)}</tbody></table></details>}
      </section>

      {pode(perfil, 'apontamentos') && <section className="cartao"><h2 className="font-semibold">Alertas</h2>{x.aps.length ? <ul className="divide-y text-sm">{x.aps.map((a) => <li key={a.id} className="py-2"><Selo tom={emAberto(a) ? (a.gravidade === 'grave' ? 'grave' : 'atencao') : 'neutro'}>{emAberto(a) ? (a.gravidade === 'grave' ? 'Grave' : 'Atenção') : 'Encerrado'}</Selo> {a.resumo}<Evidencias json={a.evidencias} limitacoes={a.limitacoes} /></li>)}</ul> : <p className="text-sm text-slate-500">Nenhum alerta gravado. Isso não garante regularidade.</p>}</section>}

      <section className="cartao overflow-x-auto"><h2 className="font-semibold">Termos aditivos e apostilamentos (PNCP)</h2>
        {c.termos.length ? <><table className="tabela !text-xs"><thead><tr><th>Termo</th><th>Assinatura</th><th>Publicação</th><th>O que muda</th><th className="n">Valor</th><th>Nova vigência</th></tr></thead><tbody>{c.termos.map((z) => <tr key={z.id}><td>{z.tipo} {z.numero}</td><td>{dia(z.assinatura)}</td><td>{dia(z.publicadoEm)}</td><td>{[z.acrescimoSupressao && 'acréscimo ou supressão', z.mudaVigencia && 'vigência', z.mudaFornecedor && 'fornecedor'].filter(Boolean).join(', ') || 'outro'}<div className="text-slate-500">{z.objeto.slice(0, 200)}</div></td><td className="n">{z.valorAcrescido === null ? '—' : brl(z.valorAcrescido)}</td><td>{dia(z.fim)}</td></tr>)}</tbody></table>
          <p className="text-xs mt-1">Pelos termos: acréscimos {brl(t.acrescimos)}, supressões {brl(t.supressoes)}, reajustes e outras mudanças {brl(t.outras)}. Valor atualizado pelos termos: <b>{brl(t.atualizado)}</b>{t.atualizado !== c.valorAtual && ', diferente do portal'}.</p></>
          : <p className="text-sm text-slate-500">{c.pncp?.detalhesLidosDe ? 'Nenhum termo publicado.' : 'Ainda não verificado: o contrato não foi relacionado ao PNCP ou os detalhes não foram lidos.'}</p>}
      </section>

      <section className="cartao overflow-x-auto"><h2 className="font-semibold">Documentos</h2>
        <table className="tabela !text-xs"><thead><tr><th>Documento</th><th>Situação</th><th>Observação</th>{decide && <th>Conferência no processo</th>}</tr></thead><tbody>{x.verificacoes.map((v) => <tr key={v.item}><td>{v.item}</td><td><Selo tom={TOM_DOC[v.situacao]}>{ROT[v.situacao]}</Selo></td><td>{v.detalhe}</td>{decide && <td>{v.situacao !== 'encontrado' && <form action={registrarDocumento} className="flex gap-1"><input type="hidden" name="contratoId" value={id} /><input type="hidden" name="item" value={v.item} /><input name="texto" required minLength={15} aria-label={`Conferência de ${v.item}`} placeholder="como foi conferido" className="campo !text-xs py-1 w-44" />{v.situacao === 'inexistente' ? <button name="situacao" value="desfeito" className="btn-sec !text-xs">Desfazer</button> : <button name="situacao" value="inexistente" className="btn-sec !text-xs">Não existe</button>}</form>}</td>}</tr>)}</tbody></table>
        <p className="text-xs text-slate-500 my-1">Não localizado não quer dizer que não existe: o documento pode estar só no processo administrativo.</p>
        {x.docs.length > 0 && <ul className="divide-y text-sm">{x.docs.map((d) => { const cs = JSON.parse(d.extracao) as Campo[]; return (
          <li key={d.id} className="py-2"><a className="text-emerald-700 hover:underline" href={d.url} target="_blank" rel="noreferrer">{d.titulo || d.tipo}</a> <span className="text-xs text-slate-500">{d.tipo} · publicado em {dia(d.publicadoEm)} · {SIT_DOC[d.situacao] ?? d.situacao}{d.erro && ` (${d.erro})`}{d.confianca && ` · confiança ${nivelConfianca(d.confianca)}`}{d.metodo === 'ocr' && ', lido de imagem'}{d.baixadoEm && ` · coletado em ${momento(d.baixadoEm)}`}</span>
            {d.sha256 && <div className="text-xs text-slate-400 break-all">Prova de integridade (SHA-256): {d.sha256}</div>}
            {cs.length > 0 && <details className="text-xs"><summary className="cursor-pointer text-emerald-700">O que foi lido ({cs.length})</summary><table className="tabela !text-xs"><thead><tr><th>Dado</th><th>Valor</th><th>Página</th><th>Trecho</th></tr></thead><tbody>{cs.map((k, i) => <tr key={i}><td>{k.campo}</td><td>{k.valor}</td><td>{k.pagina}</td><td className="text-slate-500">{k.trecho}</td></tr>)}</tbody></table></details>}
            {d.conferidoPor ? <p className="text-xs">Leitura conferida por {d.conferidoPor}</p> : decide && d.situacao === 'lido' && <form action={conferirDocumento}><input type="hidden" name="id" value={d.id} /><button className="btn-sec !text-xs">Marcar leitura como conferida</button></form>}
          </li>); })}</ul>}
      </section>

      {itensPortal.length > 0 && <section className="cartao overflow-x-auto"><h2 className="font-semibold">Itens do contrato no portal: antes e agora</h2>
        <table className="tabela !text-xs"><thead><tr><th>Item</th><th className="n">Quantidade inicial</th><th className="n">Quantidade atual</th><th className="n">Preço inicial</th><th className="n">Preço atual</th><th className="n">Total inicial</th><th className="n">Total atual</th></tr></thead><tbody>{itensPortal.map((i) => <tr key={i.id}><td>{i.descricao.slice(0, 240)}</td><td className="n">{i.qtdAnterior}</td><td className="n">{i.qtdAtual}</td><td className="n">{i.unitarioAnterior}</td><td className="n">{i.unitarioAtual}</td><td className="n">{brl(i.totalAnterior)}</td><td className="n">{i.totalAtual > i.totalAnterior ? <b>{brl(i.totalAtual)}</b> : brl(i.totalAtual)}</td></tr>)}</tbody></table></section>}

      {itens.length > 0 && <section className="cartao overflow-x-auto"><h2 className="font-semibold">Itens, quantidades e preços (PNCP)</h2><table className="tabela !text-xs"><thead><tr><th>Item</th><th>Descrição</th><th className="n">Quantidade</th><th>Unidade</th><th className="n">Valor unitário</th></tr></thead><tbody>{itens.map((i) => <tr key={i.id}><td>{i.item}</td><td>{i.descricao.slice(0, 240)}</td><td className="n">{i.quantidade}</td><td>{i.unidade}</td><td className="n">R$ {i.valorUnitario}</td></tr>)}</tbody></table></section>}

      {x.pares.length > 0 && <section className="cartao"><h2 className="font-semibold">Contratos semelhantes</h2><ul className="text-sm">{x.pares.slice(0, 8).map((p) => { const o = outros.get(p.contratoAId === id ? p.contratoBId : p.contratoAId); return o && <li key={p.id}><Link className="text-emerald-700 hover:underline" href={`${BASE}/${o.id}`}>{o.numero}/{o.ano}</Link> · {o.fornecedorNome} · {ROTULO_SEMELHANCA[(p.revisao === 'justificavel' ? 'justificavel' : p.classificacao) as keyof typeof ROTULO_SEMELHANCA]} ({Math.round(p.textoBp / 100)}%)</li>; })}</ul><Link className="text-sm text-emerald-700 hover:underline" href={`${BASE}/semelhantes?contrato=${id}`}>Comparar lado a lado</Link></section>}

      <section><h2 className="font-semibold mb-1">Histórico de mudanças nas fontes</h2><TabelaHistorico linhas={pode(perfil, 'apontamentos') ? x.historico : x.historico.filter((h) => h.entidade !== 'apontamento')} /></section>

      <section className="cartao text-sm"><h2 className="font-semibold">Origem de cada informação</h2>
        <table className="tabela !text-xs"><tbody>
          <tr><td>Cadastro, vigência e valores</td><td>Portal da Transparência, código {c.idOrigem}. Visto pela última vez em {momento(c.vistoEm)}{c.sumiuEm && <b>. Saiu da lista do portal em {momento(c.sumiuEm)}</b>}</td></tr>
          <tr><td>Execução informada</td><td>{c.execucaoInicio || c.execucaoFim ? `${dia(c.execucaoInicio)} a ${dia(c.execucaoFim)}` : 'não publicada'}. Edital {c.edital || 'não informado'}. Licitação {c.licitacao || 'não informada'}.</td></tr>
          <tr><td>Regime jurídico</td><td>{c.regime.regime}{!c.regime.confirmado && ' (dedução, a confirmar)'}: {c.regime.motivo}</td></tr>
          <tr><td>Secretaria</td><td>{c.secretaria ? `${c.secretaria}, pelos empenhos de vínculo confirmado` : 'não identificada: o portal não informa'}</td></tr>
          <tr><td>PNCP</td><td>{c.pncp ? <><a className="text-emerald-700 hover:underline" target="_blank" rel="noreferrer" href={`https://pncp.gov.br/app/contratos/${c.pncp.orgaoCnpj}/${c.pncp.ano}/${c.pncp.sequencial}`}>{c.pncp.numeroControle}</a>, relacionado por {c.pncp.vinculoMotivo}. {c.pncp.unidade}. Publicado em {dia(c.pncp.publicadoEm)}</> : 'sem registro relacionado'}</td></tr>
          {x.divergencias.map((v) => <tr key={v.campo}><td>Divergência: {v.campo}</td><td>portal {v.portal}, PNCP {v.pncp}</td></tr>)}
          <tr><td>Sanções do fornecedor</td><td>{x.sancoes.length ? <Link className="text-emerald-700 hover:underline" href={`${BASE}/fornecedores?contrato=${id}`}>{x.sancoes.length} registro(s), ver o alcance</Link> : dados.novas.some((n) => n.fonte === 'sancoes' && n.ultimoSucesso) ? 'nenhum registro no CEIS e no CNEP' : 'ainda não consultadas'}</td></tr>
        </tbody></table></section>
      <PeDados d={dados} />
    </div>
  );
}
