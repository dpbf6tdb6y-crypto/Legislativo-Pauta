import Link from 'next/link';
import { exigir } from '@/lib/financas/auth';
import { orgaosExecutivo } from '@/lib/financas/auditoria/dados';
import { acaoResponsaveisEmLote } from '../acoes';

export const dynamic = 'force-dynamic';

// Preenche de uma vez quem responde ao Compliance em cada secretaria (a ficha da secretaria continua permitindo um por um).
export default async function Responsaveis() {
  const { db } = await exigir('auditoria_gerir', 'Responsáveis das secretarias');
  const [{ orgaos }, atuais] = await Promise.all([orgaosExecutivo(db, new Date()), db.responsavelSecretaria.findMany()]);
  const sem = orgaos.filter((o) => !atuais.some((r) => r.orgaoCod === o.orgaoCod)).length;

  return (
    <div className="space-y-4 pb-6">
      <div>
        <Link href="/dashboard/fazenda/auditoria" className="text-xs text-emerald-700 hover:underline">← todas as secretarias</Link>
        <h1 className="text-lg font-semibold">Responsáveis das secretarias</h1>
        <p className="text-sm text-slate-600">{sem ? `${sem} secretaria(s) sem responsável definido.` : 'Todas as secretarias têm responsável.'} Deixe o nome em branco para não alterar.</p>
      </div>
      <form action={acaoResponsaveisEmLote} className="cartao space-y-3">
        {orgaos.map((o) => {
          const r = atuais.find((x) => x.orgaoCod === o.orgaoCod);
          return (
            <fieldset key={o.orgaoCod} className="grid gap-2 border-b border-slate-100 pb-3 md:grid-cols-3">
              <legend className="sr-only">{o.orgaoNome}</legend>
              <p className="text-sm font-medium md:self-center">{o.orgaoCod} · {o.orgaoNome}</p>
              <input name={`nome_${o.orgaoCod}`} defaultValue={r?.nome ?? ''} maxLength={120} placeholder="Nome" aria-label={`Nome do responsável: ${o.orgaoNome}`} className="campo min-h-11" />
              <input name={`cargo_${o.orgaoCod}`} defaultValue={r?.cargo ?? ''} maxLength={120} placeholder="Cargo" aria-label={`Cargo: ${o.orgaoNome}`} className="campo min-h-11" />
            </fieldset>
          );
        })}
        <button className="btn min-h-11">Salvar responsáveis</button>
      </form>
    </div>
  );
}
