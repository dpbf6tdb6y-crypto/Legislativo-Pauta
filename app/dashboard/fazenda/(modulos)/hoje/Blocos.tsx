// Peças visuais da tela "Hoje". Só recebem o que a camada de dados (lib/compliance/hoje.ts) devolve.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FORMA, type Sinal } from '@/lib/compliance/faixas';
import { dataPorExtenso, iniciais, saudacao, type ItemAgenda } from '@/lib/compliance/calculos';
import type { CartaoTermometro, CobrancasHoje, ConfiancaHoje, DinheiroParadoHoje, Risco } from '@/lib/compliance/hoje';
import { acaoDesfazer, acaoLevarAoControlador, acaoPedirExplicacao } from './acoes';
import BotaoEnviar from './BotaoEnviar';
import RolarAteAncora from '@/app/dashboard/fazenda/_componentes/RolarAteAncora';
import { Andamento, EtiquetaOrigem, Legenda, SeloGravidade } from '@/app/components/problemas/Problema';
import ControlesProblema, { type PodeNoProblema } from '@/app/dashboard/fazenda/_componentes/ControlesProblema';
import type { Problema } from '@/lib/compliance/problemas';

const BORDA: Record<Sinal, string> = { grave: 'border-l-red-600', atencao: 'border-l-orange-500', folgado: 'border-l-emerald-600', sem_dado: 'border-l-slate-300' };

const GRAVIDADE_DO_SINAL = { grave: 'grave', atencao: 'atencao', folgado: 'em_dia' } as const;
const CINZA = 'inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-700';

/** Gravidade pelo selo comum. "Sem dado" não é gravidade: fica cinza. */
export function Selo({ sinal, texto }: { sinal: Sinal; texto: string }) {
  if (sinal !== 'sem_dado') return <SeloGravidade gravidade={GRAVIDADE_DO_SINAL[sinal]} texto={texto} />;
  return <span className={CINZA}><span aria-hidden="true">{FORMA[sinal]}</span>{texto}</span>;
}

const PRIMARIO = 'inline-flex min-h-11 items-center justify-center rounded-md bg-[#0B3A4C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#146484]';
const SECUNDARIO = 'inline-flex min-h-11 items-center justify-center rounded-md border border-[#146484] bg-white px-4 py-2 text-sm font-semibold text-[#0B3A4C] hover:bg-sky-50';
const LINK = 'inline-flex min-h-11 items-center text-sm font-semibold text-[#146484] underline-offset-2 hover:underline';

export function Cabecalho({ nome, cargo, agora, confianca }: { nome: string; cargo: string; agora: Date; confianca: ConfiancaHoje }) {
  return (
    <header className="rounded-xl border border-[#D3EFFA] bg-[#ECF8FD] p-4 text-[#0B3A4C] sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto min-w-0 break-words text-xl font-bold sm:text-2xl">{saudacao(agora)}, {nome}.</h1>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#146484] text-sm font-bold text-white">{iniciais(nome)}</span>
          <span className="text-sm leading-tight"><b className="block">{nome}</b><span className="text-slate-600">{cargo}</span></span>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-700">
        {dataPorExtenso(agora)} · Portal até {confianca.portalAte} · relatórios oficiais até {confianca.relatoriosAte}
      </p>
      <details className="mt-2">
        <summary className={`inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-slate-300 bg-slate-100 px-4 text-sm font-semibold text-slate-900`}>
          <span aria-hidden="true">{confianca.confiavel ? '●' : '▲'}</span>
          {confianca.confiavel ? `Dados de ${confianca.dadosDe} · Confiáveis` : `Dados de ${confianca.dadosDe} · Dados parciais`}
          <span aria-hidden="true" className="text-xs underline">o que é isso?</span>
        </summary>
        <p className="mt-2 max-w-3xl rounded-md bg-white p-3 text-sm text-slate-800">{confianca.explicacao}</p>
      </details>
    </header>
  );
}

export function BlocoResumo({ frase, atalhos }: { frase: string; atalhos: { rotulo: string; valor: string; detalhe?: string; href: string }[] }) {
  return (
    <section aria-label="Resumo" className="rounded-xl border border-[#146484]/30 bg-white p-4 sm:p-5">
      <p className="text-base leading-relaxed text-slate-900 sm:text-lg">{frase}</p>
      <ul className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {atalhos.map((a) => (
          <li key={a.rotulo}>
            <a href={a.href} className="flex h-full min-h-11 flex-col items-center text-center rounded-lg border border-slate-200 p-3 hover:border-[#146484] hover:bg-sky-50">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">{a.rotulo}</span>
              <span className="text-2xl font-bold text-[#0B3A4C]">{a.valor}</span>
              {a.detalhe && <span className="text-xs text-slate-600">{a.detalhe}</span>}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-600">
        Pontos para análise. O sistema não afirma que algo é irregular: quem conclui é o controlador e o jurídico.
      </p>
    </section>
  );
}

export function Termometro({ cartoes }: { cartoes: CartaoTermometro[] }) {
  return (
    <section id="termometro" aria-labelledby="t-termometro" className="scroll-mt-20">
      <RolarAteAncora prefixo="alerta-" />
      <h2 id="t-termometro" className="mb-2 text-lg font-bold text-[#0B3A4C]">Como o Tribunal veria hoje</h2>
      {!cartoes.length && <p className="cartao text-sm text-slate-600">Os relatórios oficiais ainda não estão no sistema.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {cartoes.map((c) => (
          <li key={c.assunto} id={`alerta-${c.assunto}`} className={`scroll-mt-20 target:ring-2 target:ring-[#146484] flex flex-col rounded-lg border border-l-4 border-slate-200 bg-white p-3 ${BORDA[c.sinal]}`}>
            <div className="mb-1"><Selo sinal={c.sinal} texto={c.selo} /></div>
            <h3 className="text-sm font-bold text-slate-900">{c.nome} {c.sigla && <small className="font-normal text-slate-500">({c.sigla})</small>}</h3>
            <p className="text-2xl font-bold tabular-nums text-[#0B3A4C]">{c.valor}</p>
            <p className="text-xs text-slate-600">{c.regra}</p>
            <p className="mt-1 text-sm text-slate-800">{c.folga}</p>
            <p className="mt-2 text-[11px] text-slate-500">{c.fonte}</p>
            <Link href={c.href} className={`${LINK} mt-auto`}>Ver detalhes →</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const dataBR = (d: Date) => d.toLocaleDateString('pt-BR');

function Botoes({ r, secretarias, prazoDias, antesDaDecisao }: { r: Risco; secretarias: { orgaoCod: string; orgaoNome: string }[]; prazoDias: number; antesDaDecisao: boolean }) {
  // depois da decisão não se pede explicação de novo: o acompanhamento segue pela barra de fases
  if (!antesDaDecisao) return null;
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      {r.cobranca ? (
        <div className="flex flex-wrap items-center gap-2" role="status">
          <span className="text-sm font-semibold text-slate-800">
            {r.cobranca.status === 'respondido' ? '✓ A secretaria respondeu. Falta validar.'
              : r.cobranca.status === 'resolvido' ? '✓ Cobrança resolvida.'
              : `✓ Cobrança enviada.${r.cobranca.prazo ? ` Resposta até ${dataBR(r.cobranca.prazo)}.` : ''}`}
          </span>
          {r.cobranca.podeDesfazer && (
            <form action={acaoDesfazer}>
              <input type="hidden" name="pontoId" value={r.cobranca.pontoId} />
              <BotaoEnviar className={SECUNDARIO}>Desfazer</BotaoEnviar>
            </form>
          )}
        </div>
      ) : (
        <form action={acaoPedirExplicacao} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="chave" value={r.chave} />
          {!r.secretaria && (
            <label className="block text-xs font-semibold text-slate-700">Quem vai responder
              <select name="orgaoCod" required defaultValue="" className="campo mt-1 block min-h-11 w-full max-w-[18rem]">
                <option value="" disabled>Escolha a secretaria</option>
                {secretarias.map((s) => <option key={s.orgaoCod} value={s.orgaoCod}>{s.orgaoNome}</option>)}
              </select>
            </label>
          )}
          <BotaoEnviar className={PRIMARIO}>Pedir explicação · prazo {prazoDias} dias</BotaoEnviar>
        </form>
      )}
      {r.levado ? (
        <p className="inline-flex min-h-11 items-center text-sm font-semibold text-slate-800" role="status">
          ✓ Levado ao controlador por {r.levado.por} em {dataBR(r.levado.em)}{r.levado.status !== 'para_analise' ? ` · analisado: ${r.levado.status}` : ''}
        </p>
      ) : (
        <form action={acaoLevarAoControlador}>
          <input type="hidden" name="chave" value={r.chave} />
          <BotaoEnviar className={SECUNDARIO}>Levar ao controlador</BotaoEnviar>
        </form>
      )}
    </div>
  );
}

export function Riscos({ riscos, resolvidos, problemas, regrasPendentes, temApontamentosDeRegra, secretarias, prazoDias, prazoSugerido, hoje, pode, podeAgir, podeVerRegras }: {
  problemas: Map<string, Problema>; prazoSugerido: string; hoje: string; pode: PodeNoProblema;
  riscos: Risco[]; resolvidos: Risco[]; regrasPendentes: number; temApontamentosDeRegra: boolean;
  secretarias: { orgaoCod: string; orgaoNome: string }[]; prazoDias: number; podeAgir: boolean; podeVerRegras: boolean;
}) {
  const primeiroAtencao = riscos.findIndex((r) => r.sinal === 'atencao');
  return (
    <section id="riscos" aria-labelledby="t-riscos" className="scroll-mt-20 space-y-3">
      <h2 id="t-riscos" className="text-lg font-bold text-[#0B3A4C]">Riscos para agir agora</h2>
      {regrasPendentes > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-orange-500 bg-orange-50 p-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-orange-950">
            <b><span aria-hidden="true">▲ </span>{regrasPendentes === 1 ? '1 regra de conferência espera o controlador.' : `${regrasPendentes} regras de conferência esperam o controlador.`}</b>{' '}
            Enquanto não forem aprovadas, o sistema não confere contratos nem pagamentos por essas regras e não avisa sobre esses riscos.
          </p>
          {podeVerRegras && <Link href="/dashboard/fazenda/regras" className={PRIMARIO}>Revisar regras</Link>}
        </div>
      )}
      <Legenda />
      {!riscos.length && <p className="cartao text-sm text-slate-600">Nenhum ponto para agir nos números que o sistema confere hoje.</p>}
      <ul className="space-y-3">
        {riscos.map((r, i) => {
          const pb = problemas.get(r.chave)!;
          const { fase } = pb.estado;
          return (
          <li key={r.chave} id={i === primeiroAtencao ? 'riscos-atencao' : undefined} className={`scroll-mt-20 rounded-lg border border-l-4 border-slate-200 bg-white p-4 ${BORDA[r.sinal]}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Selo sinal={r.sinal} texto={r.selo} />
              <EtiquetaOrigem origem={pb.origem} />
              {r.base && <span className="text-xs text-slate-500">{r.base}</span>}
            </div>
            <h3 className="mt-1 text-base font-bold text-slate-900">{r.titulo}</h3>
            <p className="break-words text-sm text-slate-700">{r.detalhe}</p>
            {r.chave.startsWith('hoje:regra:') && (
              <p className="mt-1 text-xs text-slate-600">Este cartão reúne vários casos: as fases dele são do conjunto. Cada caso tem as próprias fases na Auditoria interna.</p>
            )}
            <p className="mt-2 text-sm text-slate-800"><b>O que o Tribunal pode apontar:</b> {r.tribunal}</p>
            <div className="mt-2"><Andamento situacao={pb} hoje={hoje} titulo={r.titulo} /></div>
            <div className="mt-2 rounded-md border border-[#146484]/30 bg-sky-50 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#146484]">O que fazer</p>
              <p className="text-sm text-slate-900">{r.fazer}</p>
              <p className="mt-1 text-sm text-slate-700">
                <b>Responsável:</b> {r.cobranca?.orgaoNome ?? r.secretaria?.orgaoNome ?? 'secretaria a definir'}
              </p>
            </div>
            {podeAgir && <Botoes r={r} secretarias={secretarias} prazoDias={prazoDias}
              antesDaDecisao={fase === 'levantado' || fase === 'em_analise'} />}
            <div className="mt-2">
              <ControlesProblema problema={pb} pode={pode} secretarias={secretarias} secretariaSugerida={r.cobranca?.orgaoCod ?? r.secretaria?.orgaoCod ?? ''}
                textoSugerido={r.fazer} prazoSugerido={prazoSugerido} hoje={hoje} />
            </div>
            <Link href={r.href} className={LINK}>Ver os números →</Link>
          </li>
          );
        })}
      </ul>
      {resolvidos.length > 0 && (
        <div className="cartao text-sm text-slate-700">
          <p>
            {resolvidos.length === 1 ? '1 assunto resolvido saiu desta lista, mas os números ainda o mostram:' : `${resolvidos.length} assuntos resolvidos saíram desta lista, mas os números ainda os mostram:`}{' '}
            {resolvidos.map((r) => r.titulo).join('; ')}.
          </p>
          {podeVerRegras && <Link href="/dashboard/fazenda/apontamentos/resolvidos" className={LINK}>Ver o registro dos resolvidos →</Link>}
        </div>
      )}
      {!temApontamentosDeRegra && <ExemplosDeRegras />}
    </section>
  );
}

// exemplos sem dado inventado: tudo o que seria número ou nome fica entre colchetes
const EXEMPLOS = [
  { origem: 'sistema', titulo: 'Pagamento depois do fim do contrato', nota: 'regra C2a', texto: 'O contrato [número/ano] com [fornecedor] terminou em [data]; houve pagamento de [valor] em [data].' },
  { origem: 'sistema', titulo: 'Possível compra fracionada para não licitar', nota: 'regra C5', texto: '[fornecedor] recebeu [quantidade] empenhos sem contrato para [tipo de compra], que somam [valor] em [ano], acima de [limite de dispensa].' },
  { origem: 'sistema', titulo: 'Verba vinculada usada no lugar errado', nota: 'depende da fonte de recurso, que virá do ERP', texto: 'Recurso de [fonte vinculada] pagou [despesa] de [secretaria], no valor de [valor].' },
  { origem: 'gestor', titulo: 'Aviso de uma secretaria', nota: '', texto: '[secretaria] avisa que [o que aconteceu] em [data] e precisa de [providência] até [prazo].' },
  { origem: 'controladoria', titulo: 'Ponto da auditoria interna', nota: '', texto: 'A auditoria interna verificou [fato] em [processo ou documento] e pede [providência] a [secretaria].' },
] as const;

function ExemplosDeRegras() {
  return (
    <div className="rounded-lg border-2 border-dashed border-slate-300 bg-white/60 p-4">
      <h3 className="text-sm font-bold text-slate-700">Exemplos de como outros pontos vão aparecer</h3>
      <p className="text-xs text-slate-600">Modelos, sem dados reais: o que está entre colchetes ainda não existe. Este quadro some quando houver apontamento real.</p>
      <ul className="mt-2 space-y-2">
        {EXEMPLOS.map((e) => (
          <li key={e.titulo} className="text-sm text-slate-600">
            <EtiquetaOrigem origem={e.origem} />{' '}
            <b className="text-slate-700">{e.titulo}</b>{e.nota && <> <small className="text-slate-600">({e.nota})</small></>}
            <span className="block">{e.texto}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Lateral({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`t-${id}`} className="scroll-mt-20 rounded-lg border border-slate-200 bg-white p-4">
      <h2 id={`t-${id}`} className="mb-2 text-base font-bold text-[#0B3A4C]">{titulo}</h2>
      {children}
    </section>
  );
}

export function Prazos({ itens }: { itens: ItemAgenda[] }) {
  return (
    <Lateral id="prazos" titulo="Próximos 30 dias">
      <ol className="space-y-3">
        {itens.map((i, n) => (
          <li key={`${i.titulo}-${n}`} className="flex gap-3">
            <div className="w-14 shrink-0 text-center">
              {i.data ? (
                <>
                  <b className="block text-sm text-[#0B3A4C]">{i.data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</b>
                  <span className="text-[11px] text-slate-500">{i.dias === 0 ? 'hoje' : `em ${i.dias} dia${i.dias === 1 ? '' : 's'}`}</span>
                </>
              ) : <span className="text-[11px] text-slate-500">sem data</span>}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{i.titulo}</p>
              <p className="text-xs text-slate-600">{i.detalhe}</p>
              {i.base && <p className="text-[11px] text-slate-500">{i.base}</p>}
              {i.href && <Link href={i.href} className={LINK}>{i.rotuloLink} →</Link>}
            </div>
          </li>
        ))}
      </ol>
    </Lateral>
  );
}

export function DinheiroParado({ d }: { d: DinheiroParadoHoje }) {
  return (
    <Lateral id="parado" titulo="Dinheiro parado">
      <p className="text-sm text-slate-800">{d.anoPct} do ano já passou. O que não for empenhado até 31/12 não vira obra nem serviço este ano.</p>
      {!d.secretarias.length && <p className="mt-2 text-sm text-slate-600">Nenhuma secretaria nesse critério.</p>}
      <ul className="mt-3 space-y-3">
        {d.secretarias.map((s) => (
          <li key={s.orgaoCod}>
            <Link href={`/dashboard/fazenda/auditoria/${s.orgaoCod}`} className="block min-h-11 rounded-md hover:bg-sky-50">
              <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="min-w-0 text-sm font-semibold text-slate-900">{s.nome}</span>
                <b className="text-sm tabular-nums text-[#0B3A4C]">{s.saldo}</b>
              </span>
              <span className="relative mt-1 block h-3 rounded bg-slate-200" role="img" aria-label={`Empenhado ${s.empenhadoPct}; ano decorrido ${d.anoPct}`}>
                <span className="absolute inset-y-0 left-0 rounded bg-[#146484]" style={{ width: `${Math.min(s.empenhadoBp / 100, 100)}%` }} />
                <span className="absolute -bottom-1 -top-1 w-0.5 bg-slate-900" style={{ left: `${Math.min(d.anoBp / 100, 100)}%` }} />
              </span>
              <span className="text-xs text-slate-600">{s.empenhadoPct} empenhado</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">O traço escuro marca quanto do ano já passou. Valor: o que ainda não foi empenhado do orçamento atualizado. {d.criterio}</p>
    </Lateral>
  );
}

const SITUACAO: Record<CobrancasHoje['itens'][number]['situacao'], { forma: string; texto: string }> = {
  'no prazo': { forma: '○', texto: 'No prazo' },
  vencida: { forma: '!', texto: 'Vencida' },
  respondida: { forma: '✓', texto: 'Respondida · falta validar' },
};

export function Cobrancas({ c, podeDefinir, podeVerRegistro }: { c: CobrancasHoje; podeDefinir: boolean; podeVerRegistro: boolean }) {
  return (
    <Lateral id="cobrancas" titulo="Cobranças em andamento">
      {c.secretariasSemResponsavel > 0 && (
        <div className="mb-3 rounded-md border border-amber-400 bg-amber-50 p-2 text-sm text-amber-950">
          <span aria-hidden="true">▲ </span>
          {c.secretariasSemResponsavel === 1 ? '1 secretaria não tem responsável definido' : `${c.secretariasSemResponsavel} secretarias não têm responsável definido`} para responder ao Compliance.
          {podeDefinir && <Link href="/dashboard/fazenda/auditoria/responsaveis" className={`${LINK} block`}>Definir responsáveis →</Link>}
        </div>
      )}
      {!c.itens.length && <p className="text-sm text-slate-600">Nenhuma cobrança aberta. Use &apos;Pedir explicação&apos; em um risco.</p>}
      <ul className="divide-y divide-slate-100">
        {c.itens.map((i) => (
          <li key={i.pontoId} className="py-2">
            <span className={CINZA}><span aria-hidden="true">{SITUACAO[i.situacao].forma}</span>{SITUACAO[i.situacao].texto}</span>
            <p className="mt-1 text-sm font-semibold text-slate-900">{i.pedido}</p>
            <p className="text-xs text-slate-600">{i.responsavel} · prazo {i.prazo}</p>
            <Link href={`/dashboard/fazenda/auditoria/${i.orgaoCod}`} className={LINK}>Abrir →</Link>
          </li>
        ))}
      </ul>
      {podeVerRegistro && <Link href="/dashboard/fazenda/apontamentos/resolvidos" className={LINK}>Ver o registro dos resolvidos →</Link>}
    </Lateral>
  );
}

