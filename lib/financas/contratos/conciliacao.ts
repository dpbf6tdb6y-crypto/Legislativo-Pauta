// Conciliação contrato × empenho × liquidação × pagamento. Função pura, em centavos.
// O pagamento publicado já traz o valor cheio, com os descontos retidos dentro (conferido em 1.413 empenhos com desconto: em 1.410 o pago
// é igual ao liquidado). Somar os descontos contaria o mesmo dinheiro duas vezes.
// Só entra como confirmado o empenho com vínculo forte; o resto fica à parte, com o rótulo abaixo.

export const NAO_CONFIRMADA = 'VINCULAÇÃO NÃO CONFIRMADA';

export interface EventoFin { idOrigem: number; numero?: string; data: Date; valor: bigint }
export interface EmpenhoFin {
  id: number; idOrigem: number; numero: string; ano: number; data: Date; tipo: string; orgao: string; descricao: string; contaDespesa: string;
  valor: bigint; anulado: bigint; inconsistencia: string | null;
  liquidacoes: EventoFin[]; pagamentos: EventoFin[];
  certeza: string; motivo: string;
}
export interface Somas {
  empenhos: number; empenhadoBruto: bigint; anulado: bigint; empenhado: bigint; liquidado: bigint;
  pago: bigint; restosCancelados: bigint;
}
export interface Conciliacao {
  situacao: 'confirmada' | typeof NAO_CONFIRMADA | 'SEM REGISTRO FINANCEIRO IDENTIFICADO';
  confirmado: Somas;
  /** empenhos do mesmo credor sem prova do contrato: nunca entram nos totais */
  aConfirmar: Somas;
  porAno: { ano: number; somas: Somas }[];
  saldoContratual: bigint | null; // valor atualizado − empenhado
  saldoEmpenhos: bigint; // empenhado − liquidado − restos cancelados
  pendentePagamento: bigint; // liquidado − pago
  cobertura: 'completa' | 'parcial';
  limitacoes: string[];
}

const z = 0n;
const somaEv = (xs: { valor: bigint }[]) => xs.reduce((s, x) => s + x.valor, z);

export function somar(emps: EmpenhoFin[], rpCancelado: Map<number, bigint>): Somas {
  const r: Somas = { empenhos: emps.length, empenhadoBruto: z, anulado: z, empenhado: z, liquidado: z, pago: z, restosCancelados: z };
  for (const e of emps) {
    r.empenhadoBruto += e.valor; r.anulado += e.anulado;
    r.liquidado += somaEv(e.liquidacoes);
    r.pago += somaEv(e.pagamentos); // estorno publicado vem negativo e se abate sozinho
    r.restosCancelados += rpCancelado.get(e.idOrigem) ?? z;
  }
  r.empenhado = r.empenhadoBruto - r.anulado;
  return r;
}

export function conciliarContrato(
  c: { inicio: Date | null; assinatura: Date | null; valorInicial: bigint; valorAtual: bigint },
  empenhos: EmpenhoFin[], rpCancelado: Map<number, bigint>, anosCompletos: Set<number>, hoje: Date,
): Conciliacao {
  const certos = empenhos.filter((e) => e.certeza === 'alta'), incertos = empenhos.filter((e) => e.certeza !== 'alta');
  const confirmado = somar(certos, rpCancelado), aConfirmar = somar(incertos, rpCancelado);
  const anos = [...new Set(certos.map((e) => e.ano))].sort((a, b) => a - b);
  const limitacoes: string[] = [];
  const comeco = (c.inicio ?? c.assinatura)?.getUTCFullYear() ?? null;
  const faltam: number[] = [];
  if (comeco !== null) for (let a = comeco; a <= hoje.getUTCFullYear(); a++) if (!anosCompletos.has(a)) faltam.push(a);
  const cobertura = comeco === null || faltam.length ? 'parcial' : 'completa';
  if (comeco === null) limitacoes.push('O contrato não tem data de início publicada.');
  if (faltam.length) limitacoes.push(`Empenhos não coletados por inteiro em ${faltam.length > 3 ? `${faltam[0]} a ${faltam.at(-1)}` : faltam.join(', ')}: os totais podem ser menores que os reais.`);
  if (incertos.length) limitacoes.push(`${incertos.length} empenho(s) do mesmo credor sem prova do contrato ficaram fora dos totais.`);
  if (certos.some((e) => e.inconsistencia)) limitacoes.push('Há empenho com valores que não fecham na própria fonte.');
  // o portal mostra o empenho original e não publica o reforço: quando o liquidado passa dele, o liquidado é o piso do que foi empenhado
  const semReforco = certos.filter((e) => somaEv(e.liquidacoes) > e.valor - e.anulado);
  if (semReforco.length) limitacoes.push(`${semReforco.length} empenho(s) com liquidado maior que o empenhado publicado: o portal não mostra reforços, então o total empenhado está menor que o real.`);
  const comprometido = confirmado.empenhado + semReforco.reduce((s, e) => s + somaEv(e.liquidacoes) - (e.valor - e.anulado), z);
  const positivo = (v: bigint) => (v > z ? v : z);
  return {
    situacao: certos.length ? 'confirmada' : incertos.length ? NAO_CONFIRMADA : 'SEM REGISTRO FINANCEIRO IDENTIFICADO',
    confirmado, aConfirmar,
    porAno: anos.map((ano) => ({ ano, somas: somar(certos.filter((e) => e.ano === ano), rpCancelado) })),
    saldoContratual: c.valorAtual > z ? c.valorAtual - comprometido : null,
    saldoEmpenhos: positivo(comprometido - confirmado.liquidado - confirmado.restosCancelados),
    pendentePagamento: positivo(confirmado.liquidado - confirmado.pago),
    cobertura, limitacoes,
  };
}

/**
 * Valor atualizado pelos termos publicados. Acréscimo e supressão (alteração do objeto) contam para o limite legal;
 * reajuste, repactuação e prorrogação entram no valor, mas não no limite.
 */
export function valorPorTermos(valorInicial: bigint, termos: { excluido: boolean; acrescimoSupressao: boolean; valorAcrescido: bigint | null }[]) {
  let acrescimos = z, supressoes = z, outras = z;
  for (const t of termos) {
    if (t.excluido || t.valorAcrescido === null) continue;
    if (!t.acrescimoSupressao) outras += t.valorAcrescido;
    else if (t.valorAcrescido >= z) acrescimos += t.valorAcrescido;
    else supressoes -= t.valorAcrescido;
  }
  return { acrescimos, supressoes, outras, atualizado: valorInicial + acrescimos - supressoes + outras };
}
