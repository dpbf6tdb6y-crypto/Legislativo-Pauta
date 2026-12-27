import Link from 'next/link';
import { brl, brlCurto } from '@/lib/financas/dinheiro';
import { carregarVisao, porFornecedor, situacaoDados } from '@/lib/financas/contratos/consultas';
import { fonteLida } from '@/lib/financas/contratos/dados';
import { alcancaMunicipio, sancaoVigente } from '@/lib/financas/contratos/fontes';
import { docVisivel, normalizar } from '@/lib/financas/contratos/texto';
import type { SocioC } from '@/lib/financas/conectores/receita';
import { pode } from '@/lib/financas/perfis';
import { AbasContratos, BASE, dia, exigirInteligencia, momento, Numero, Paginas, PeDados, Selo } from '@/app/dashboard/fazenda/_componentes/ContratosBase';

const TAM = 50;
const ALCANCE = { sim: 'pode alcançar Nova Lima', nao: 'não alcança Nova Lima, pelo que o cadastro informa', conferir: 'alcance a conferir' };

export default async function Fornecedores({ searchParams: f }: { searchParams: { doc?: string; contrato?: string; q?: string; pg?: string } }) {
  const { s, db } = await exigirInteligencia('Contratos: fornecedores', `doc=${f.doc ?? ''} contrato=${f.contrato ?? ''} busca=${f.q ?? ''}`);
  const hoje = new Date(), pg = Math.max(1, Number(f.pg) || 1);
  const [ls, dados, sancoes, lidas] = await Promise.all([carregarVisao(db, hoje), situacaoDados(db, hoje), db.sancaoFornecedor.findMany(), fonteLida(db, 'sancoes')]);
  const todos = porFornecedor(ls), sel = f.doc ? todos.find((x) => x.doc === f.doc) : f.contrato ? todos.find((x) => x.contratos.some((c) => c.id === Number(f.contrato))) : null, q = normalizar(f.q ?? ''), qd = (f.q ?? '').replace(/\D/g, '');
  const empresa = sel?.doc ? await db.empresaFornecedor.findFirst({ where: { cnpj: sel.doc } }) : null, socios = empresa ? (JSON.parse(empresa.socios) as SocioC[]) : [];
  const lista = todos.filter((x) => !q || normalizar(x.nome).includes(q) || (qd.length >= 4 && x.doc.includes(qd)));
  const vigentes = (doc: string) => sancoes.filter((x) => doc && x.documento === doc && !x.sumiuEm && sancaoVigente(x, hoje)).length;
  return (
    <div className="space-y-3">
      <AbasContratos atual="fornecedores" perfil={s.perfil} />
      {(f.doc || f.contrato) && !sel && <div className="cartao text-sm">Fornecedor não encontrado.</div>}
      {sel ? (
        <>
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-semibold mr-auto">{sel.nome} <span className="font-normal text-sm text-slate-500">{docVisivel(sel.doc)}</span></h1><Link className="btn-sec" href={`${BASE}/fornecedores`}>Todos os fornecedores</Link></div>
          <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
            <Numero rotulo="Contratos" valor={sel.contratos.length} nota={`${sel.vigentes} vigente(s), ${sel.contratos.length - sel.vigentes} encerrado(s)`} /><Numero rotulo="Contratado / atualizado" valor={brlCurto(sel.atualizado)} nota={`inicial ${brl(sel.contratado)}`} />
            <Numero rotulo="Empenhado (confirmado)" valor={brlCurto(sel.empenhado)} title={brl(sel.empenhado)} /><Numero rotulo="Liquidado / pago" valor={brlCurto(sel.pago)} nota={`liquidado ${brl(sel.liquidado)}`} />
          </div>
          <p className="text-sm">Secretarias atendidas: {sel.secretarias.join('; ') || 'não identificadas'}. Termos publicados no PNCP: {sel.termos}.{pode(s.perfil, 'apontamentos') && <> Alertas em aberto: <Link className="text-emerald-700 hover:underline" href={`${BASE}/auditoria?fornecedor=${encodeURIComponent(sel.nome)}`}>{sel.alertas}</Link>.</>}</p>
          <section className="cartao text-sm"><h2 className="font-semibold">Cadastro do CNPJ (dados abertos da Receita Federal)</h2>
            {empresa?.nome ? <><p>Aberta em {dia(empresa.abertura)}. Situação: {empresa.situacao.toLowerCase() || 'não informada'}. Atividade principal: {empresa.atividade || 'não informada'}. Capital social: {empresa.capital === null ? 'não informado' : brl(empresa.capital)}.</p>{socios.length > 0 && <p>Sócios e administradores: {socios.map((x) => x.nome).join('; ')}.</p>}<p className="text-xs text-slate-500">Lido em {momento(empresa.coletadoEm)}. Mostra a situação de hoje, não a da data de cada contrato.</p></> : <p>Ainda não lido, ou não encontrado na base.</p>}
          </section>
          <section className="cartao"><h2 className="font-semibold">Cadastros federais de sanções (CEIS e CNEP)</h2>
            {!lidas ? <p className="text-sm">Ainda não consultados. Não dá para dizer se há registro.</p> : (() => { const l = sancoes.filter((x) => x.documento === sel.doc); return l.length ? (
              <table className="tabela !text-xs"><thead><tr><th>Cadastro</th><th>Sanção</th><th>Vigência</th><th>Órgão</th><th>Abrangência</th><th>Fundamento</th></tr></thead><tbody>{l.map((x) => <tr key={x.id}><td>{x.cadastro}</td><td>{x.categoria}</td><td>{dia(x.inicio)} a {dia(x.fim)}<div>{x.sumiuEm ? 'saiu do cadastro' : sancaoVigente(x, hoje) ? <Selo tom="atencao">em vigor</Selo> : 'encerrada'}</div></td><td>{x.orgao} {x.uf}</td><td>{x.abrangencia || 'não informada'}<div className="text-slate-500">{ALCANCE[alcancaMunicipio(x)]}</div></td><td>{x.fundamento}</td></tr>)}</tbody></table>
            ) : <p className="text-sm">Nenhum registro para este CNPJ na consulta de {momento(lidas)}.</p>; })()}
            <p className="text-xs text-slate-500 mt-1">Um registro não significa, sozinho, que a empresa está impedida de contratar com Nova Lima. O alcance depende do tipo, do órgão e da data da sanção.</p>
          </section>
          <div className="cartao overflow-x-auto"><h2 className="font-semibold">Histórico de contratações</h2><table className="tabela !text-xs"><thead><tr><th>Contrato</th><th>Assinatura</th><th>Objeto</th><th>Secretaria</th><th>Modalidade</th><th>Vigência</th><th className="n">Atualizado</th></tr></thead>
            <tbody>{[...sel.contratos].sort((a, b) => (b.assinatura?.getTime() ?? 0) - (a.assinatura?.getTime() ?? 0)).map((c) => <tr key={c.id}><td><Link className="text-emerald-700 hover:underline" href={`${BASE}/${c.id}`}>{c.numero}/{c.ano}</Link></td><td>{dia(c.assinatura)}</td><td>{c.objeto.slice(0, 200)}</td><td>{c.secretaria ?? '—'}</td><td>{c.modalidade || '—'}</td><td>{dia(c.inicio)} a {dia(c.fim)}</td><td className="n">{brl(c.valorAtual)}</td></tr>)}</tbody></table></div>
        </>
      ) : (
        <>
          <h1 className="text-lg font-semibold">Fornecedores</h1>
          <form method="get" className="flex gap-2"><input name="q" aria-label="Buscar fornecedor" defaultValue={f.q ?? ''} placeholder="nome ou CNPJ" className="campo w-80 max-w-full" /><button className="btn-sec">Buscar</button></form>
          {!lidas && <p className="text-xs text-slate-500">Sanções ainda não consultadas: a coluna fica vazia até a primeira coleta do CEIS e do CNEP.</p>}
          <div className="cartao overflow-x-auto p-0"><table className="tabela !text-xs min-w-[900px]"><thead><tr><th>Fornecedor</th><th className="n">Contratos</th><th className="n">Vigentes</th><th className="n">Atualizado</th><th className="n">Empenhado</th><th className="n">Liquidado</th><th className="n">Pago</th><th>Secretarias</th><th className="n">Alertas</th><th>Sanções em vigor</th></tr></thead>
            <tbody>{!lista.length && <tr><td colSpan={10} className="text-center py-6 text-slate-500">Nenhum fornecedor encontrado.</td></tr>}{lista.slice((pg - 1) * TAM, pg * TAM).map((x) => <tr key={x.doc || x.nome}><td>{x.doc ? <Link className="text-emerald-700 hover:underline" href={`?contrato=${x.contratos[0].id}`}>{x.nome}</Link> : x.nome}<div className="text-slate-500">{docVisivel(x.doc) || 'sem CNPJ na fonte'}</div></td><td className="n">{x.contratos.length}</td><td className="n">{x.vigentes}</td><td className="n">{brl(x.atualizado)}</td><td className="n">{x.comVinculo ? brl(x.empenhado) : '—'}</td><td className="n">{x.comVinculo ? brl(x.liquidado) : '—'}</td><td className="n">{x.comVinculo ? brl(x.pago) : '—'}</td><td>{x.secretarias.slice(0, 2).join('; ')}{x.secretarias.length > 2 && ` e mais ${x.secretarias.length - 2}`}</td><td className="n">{x.alertas || '—'}</td><td>{lidas ? vigentes(x.doc) || '—' : 'não consultado'}</td></tr>)}</tbody></table></div>
          <Paginas pg={pg} total={lista.length} tam={TAM} atual={f} />
        </>
      )}
      <PeDados d={dados} />
    </div>
  );
}
