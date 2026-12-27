// Peças comuns das telas da inteligência de contratos: abas, situação dos dados e selos.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { exigir } from '@/lib/financas/auth';
import { chaveLigada } from '@/lib/financas/chaves';
import { redirect } from 'next/navigation';
import type { Permissao } from '@/lib/financas/perfis';
import { pode } from '@/lib/financas/perfis';
import type { situacaoDados } from '@/lib/financas/contratos/consultas';
import type { Evidencia } from '@/lib/financas/regras/motor';
import { FORMA } from '@/lib/compliance/faixas';

export const BASE = '/dashboard/fazenda/contratos';
const ABAS = [['', 'Contratos'], ['visao-geral', 'Visão geral'], ['semelhantes', 'Semelhantes'], ['auditoria', 'Auditoria preventiva'], ['fornecedores', 'Fornecedores'], ['qualidade', 'Qualidade dos dados'], ['historico', 'Histórico']] as const;
export type AbaContratos = (typeof ABAS)[number][0];

/** Login, permissão, módulo Contratos e a chave própria desta parte; o acesso fica registrado. */
export async function exigirInteligencia(tela: string, detalhe = '', permissao: Permissao = 'contratos', acao = 'ver') {
  const r = await exigir(permissao, tela, { detalhe, modulo: 'inteligencia_contratos', acao });
  if (!(await chaveLigada(r.s.prefeituraId, 'contratos'))) redirect('/dashboard/fazenda/desligado?modulo=contratos');
  return r;
}

export function AbasContratos({ atual, perfil }: { atual: AbaContratos; perfil: string }) {
  return (
    <nav aria-label="Contratos" className="flex flex-wrap gap-2 print:hidden">
      {ABAS.filter(([k]) => k !== 'auditoria' || pode(perfil, 'apontamentos')).map(([k, r]) => (
        <Link key={k} href={k ? `${BASE}/${k}` : BASE} aria-current={k === atual ? 'page' : undefined} className={k === atual ? 'btn' : 'btn-sec'}>{r}</Link>
      ))}
    </nav>
  );
}

export const dia = (x: Date | null | undefined) => (x ? x.toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '—');
export const momento = (x: Date | null | undefined) => (x ? x.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : 'nunca');

export function PeDados({ d, extra = [] }: { d: Awaited<ReturnType<typeof situacaoDados>>; extra?: string[] }) {
  return (
    <section className={`cartao text-xs ${d.atrasada ? 'border-orange-400' : ''}`} aria-label="Situação dos dados">
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-3">
        <div><dt className="text-slate-500">Última atualização da fonte</dt><dd>{d.portal || 'o portal não informou'}</dd></div>
        <div><dt className="text-slate-500">Última coleta realizada</dt><dd>contratos: {momento(d.coleta)} · empenhos: {momento(d.empenhos)}</dd></div>
        <div><dt className="text-slate-500">Período de referência</dt><dd>empenhos de {dia(d.de)} a {dia(d.ate)}</dd></div>
      </dl>
      <p className="mt-2 text-slate-500">Limitações da análise</p>
      <ul className="list-disc pl-5">{[...d.limitacoes, ...extra].map((l) => <li key={l}>{l}</li>)}</ul>
    </section>
  );
}

/** Semáforo: vermelho, laranja e verde, sempre com a forma e o texto junto da cor (quem não distingue cores também lê). */
export const TOM = { grave: 'bg-red-100 text-red-900', atencao: 'bg-orange-100 text-orange-900', bom: 'bg-emerald-100 text-emerald-900', neutro: 'bg-slate-100 text-slate-700' };
export const Selo = ({ tom, children }: { tom: keyof typeof TOM; children: ReactNode }) => <span className={`selo ${TOM[tom]}`}>{tom !== 'neutro' && <span aria-hidden="true">{FORMA[tom === 'bom' ? 'folgado' : tom]} </span>}{children}</span>;
export const LegendaSemaforo = () => (
  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600"><Selo tom="grave">Grave</Selo> conferir primeiro <Selo tom="atencao">Atenção</Selo> conferir <Selo tom="bom">Sem alerta</Selo> nenhuma regra aprovada apontou algo, o que não garante regularidade</p>
);
export const SeloQualidade = ({ q }: { q: { nivel: string; motivos: string[] } }) => (
  <span title={q.motivos.join('; ') || 'nada a observar'}><Selo tom={q.nivel === 'DADOS SUFICIENTES' ? 'bom' : q.nivel === 'DADOS PARCIAIS' ? 'atencao' : 'grave'}>{q.nivel}</Selo></span>
);
export const SeloVinculo = ({ s }: { s: string }) => <Selo tom={s === 'confirmada' ? 'bom' : s.startsWith('VINC') ? 'atencao' : 'neutro'}>{s === 'confirmada' ? 'vínculo confirmado' : s}</Selo>;

const BORDA = { grave: '!border-l-4 !border-l-red-600', atencao: '!border-l-4 !border-l-orange-500', bom: '!border-l-4 !border-l-emerald-600', neutro: '' };
export function Numero({ rotulo, valor, nota, href, title, tom = 'neutro' }: { rotulo: string; valor: ReactNode; nota?: ReactNode; href?: string; title?: string; tom?: keyof typeof TOM }) {
  const c = <><div className="text-xs text-slate-500">{rotulo}</div><div className="text-xl font-bold tabular-nums">{valor}</div>{nota && <div className="text-xs text-slate-500">{nota}</div>}</>;
  return href ? <Link href={href} title={title} className={`cartao block min-w-0 !px-3 !py-2 hover:border-emerald-500 ${BORDA[tom]}`}>{c}</Link> : <div title={title} className={`cartao min-w-0 !px-3 !py-2 ${BORDA[tom]}`}>{c}</div>;
}

export function Evidencias({ json, limitacoes }: { json: string; limitacoes: string }) {
  const es = JSON.parse(json) as Evidencia[];
  if (!es.length && !limitacoes) return null;
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-emerald-700">Evidências e limitações</summary>
      {es.length > 0 && <table className="tabela !text-xs mt-1"><thead><tr><th>Dado</th><th>Valor</th><th>Fonte</th></tr></thead><tbody>{es.map((e, i) => <tr key={i}><td>{e.rotulo}</td><td className="break-words">{e.valor}</td><td>{e.fonte}</td></tr>)}</tbody></table>}
      {limitacoes && <p className="mt-1"><b>Limitações:</b> {limitacoes}</p>}
    </details>
  );
}

/** Monta o endereço mantendo os filtros. */
export function montarHref(atual: Record<string, string | undefined>, mud: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...atual, ...mud })) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '?';
}
export function Paginas({ pg, total, tam, atual }: { pg: number; total: number; tam: number; atual: Record<string, string | undefined> }) {
  if (total <= tam) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      {pg > 1 && <Link className="btn-sec" href={montarHref(atual, { pg: String(pg - 1) })}>Anterior</Link>}
      {pg * tam < total && <Link className="btn-sec" href={montarHref(atual, { pg: String(pg + 1) })}>Próxima</Link>}
      <span className="text-xs text-slate-500">página {pg} de {Math.ceil(total / tam)} · {total} no total</span>
    </div>
  );
}
