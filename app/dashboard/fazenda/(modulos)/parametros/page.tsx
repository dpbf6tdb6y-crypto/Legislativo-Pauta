import { exigir } from '@/lib/financas/auth';
import { brl } from '@/lib/financas/dinheiro';
import { carregarExecucao, carregarReceita } from '@/lib/financas/painel/carregar';
import { pagoContraReceita } from '@/lib/financas/painel/fiscal';
import { assinaturaCaixa, DEFINICOES_PARAMETROS } from '@/lib/compliance/faixas';
import { ASSUNTOS, chaveSecretaria, LISTA_ASSUNTOS } from '@/lib/compliance/assuntos';
import { getParametros } from '@/lib/compliance/hoje';
import { orgaosExecutivo } from '@/lib/financas/auditoria/dados';
import { acaoComprovarCaixa, acaoCriarPrazo, acaoExcluirPrazo, acaoSalvarFaixas, acaoSalvarSecretarias } from './acoes';

export const dynamic = 'force-dynamic';

export default async function ParametrosEPrazos() {
  const { db } = await exigir('regras_aprovar', 'Parâmetros e prazos');
  const hoje = new Date();
  const [{ parametros, secretarias }, { orgaos }, prazos, exe, rec] = await Promise.all([
    getParametros(db), orgaosExecutivo(db, hoje), db.prazoTribunal.findMany({ orderBy: { data: 'asc' } }),
    carregarExecucao(db, hoje), carregarReceita(db, hoje),
  ]);
  const pr = pagoContraReceita(exe, rec);
  const comprovacao = pr ? await db.comprovacaoCaixa.findFirst({ where: { assinatura: assinaturaCaixa(pr) }, orderBy: { id: 'desc' } }) : null;

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className="text-lg font-semibold">Parâmetros e prazos</h1>
        <p className="text-sm text-slate-600">Só o controlador altera. Cada mudança fica no registro de acessos.</p>
      </div>

      <section className="cartao">
        <h2 className="mb-2 font-semibold">Faixas do semáforo e critérios</h2>
        <form action={acaoSalvarFaixas} className="space-y-3">
          {DEFINICOES_PARAMETROS.map((d) => (
            <label key={d.chave} className="block text-sm">
              <b className="font-medium">{d.rotulo}</b>
              <input name={d.chave} type="number" step="any" min={d.min} max={d.max} defaultValue={parametros[d.chave]} className="campo mt-1 block min-h-11 w-48" />
              <span className="text-xs text-slate-500">{d.ajuda} Padrão: {d.padrao.toLocaleString('pt-BR')}.</span>
            </label>
          ))}
          <button className="btn min-h-11">Salvar faixas</button>
          <p className="text-xs text-slate-500">Os limites da folha de pessoal e da dívida vêm do relatório oficial e não são editáveis.</p>
        </form>
      </section>

      <section className="cartao">
        <h2 className="mb-1 font-semibold">Secretaria que responde por cada assunto</h2>
        <p className="mb-2 text-xs text-slate-500">Sem definição, quem clica em &quot;Pedir explicação&quot; escolhe a secretaria.</p>
        <form action={acaoSalvarSecretarias} className="grid gap-3 md:grid-cols-2">
          {LISTA_ASSUNTOS.map((a) => (
            <label key={a} className="block text-sm">{ASSUNTOS[a].nome}
              <select name={chaveSecretaria(a)} defaultValue={secretarias[a] ?? ''} className="campo mt-1 block min-h-11 w-full">
                <option value="">escolher na hora</option>
                {orgaos.map((o) => <option key={o.orgaoCod} value={o.orgaoCod}>{o.orgaoCod} · {o.orgaoNome}</option>)}
              </select>
            </label>
          ))}
          <div className="md:col-span-2"><button className="btn min-h-11">Salvar secretarias</button></div>
        </form>
      </section>

      <section className="cartao">
        <h2 className="mb-1 font-semibold">Prazos do Tribunal de Contas</h2>
        <p className="mb-2 text-xs text-slate-500">Envios obrigatórios e outras datas. Aparecem na tela Hoje quando faltam 30 dias ou menos.</p>
        {!prazos.length && <p className="text-sm text-slate-500">Nenhum prazo cadastrado.</p>}
        <ul className="divide-y divide-slate-100">
          {prazos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <b>{p.data.toLocaleDateString('pt-BR')}</b> <span className="min-w-0">{p.titulo}</span>
              <span className="text-xs text-slate-500">{[p.detalhe, p.baseLegal, `por ${p.criadoPor}`].filter(Boolean).join(' · ')}</span>
              <form action={acaoExcluirPrazo} className="ml-auto">
                <input type="hidden" name="id" value={p.id} />
                <button className="btn-sec min-h-11">Excluir</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={acaoCriarPrazo} className="mt-3 grid gap-2 border-t border-slate-100 pt-3 md:grid-cols-2">
          <label className="text-sm">Data<input type="date" name="data" required className="campo mt-1 block min-h-11 w-full" /></label>
          <label className="text-sm">Nome do prazo<input name="titulo" required maxLength={200} className="campo mt-1 block min-h-11 w-full" /></label>
          <label className="text-sm">Detalhe<input name="detalhe" maxLength={500} className="campo mt-1 block min-h-11 w-full" /></label>
          <label className="text-sm">Base (norma do Tribunal)<input name="baseLegal" maxLength={200} className="campo mt-1 block min-h-11 w-full" /></label>
          <div className="md:col-span-2"><button className="btn min-h-11">Cadastrar prazo</button></div>
        </form>
      </section>

      <section className="cartao">
        <h2 className="mb-1 font-semibold">Caixa por fonte: pagou mais do que arrecadou</h2>
        {!pr ? <p className="text-sm text-slate-500">Sem receita e despesa do mesmo ano.</p>
          : pr.diferenca <= BigInt(0) ? <p className="text-sm text-slate-600">Em {pr.ano} o Município não pagou mais do que arrecadou.</p>
          : (
            <>
              <p className="text-sm">{pr.ano}: receita líquida {brl(pr.receita)}, despesa paga (sem restos a pagar) {brl(pr.pago)}, diferença <b>{brl(pr.diferenca)}</b>.</p>
              {comprovacao ? (
                <p className="mt-2 rounded border border-emerald-300 bg-emerald-50 p-2 text-sm text-emerald-900">
                  Cobertura registrada por {comprovacao.por} em {comprovacao.quando.toLocaleDateString('pt-BR')}: {comprovacao.justificativa}
                  <span className="mt-1 block text-xs">Vale só para estes números. Se a receita ou o pago mudarem, o ponto volta à tela Hoje.</span>
                </p>
              ) : (
                <form action={acaoComprovarCaixa} className="mt-2 space-y-2">
                  <input type="hidden" name="assinatura" value={assinaturaCaixa(pr)} />
                  <label className="block text-sm">Que documento comprova o caixa, por fonte de recurso, que cobre a diferença?
                    <textarea name="justificativa" required minLength={20} rows={3} className="campo mt-1 w-full" />
                  </label>
                  <button className="btn min-h-11">Registrar cobertura comprovada</button>
                  <p className="text-xs text-slate-500">Ao registrar, o ponto sai da tela Hoje enquanto os números forem os mesmos.</p>
                </form>
              )}
            </>
          )}
      </section>
    </div>
  );
}
