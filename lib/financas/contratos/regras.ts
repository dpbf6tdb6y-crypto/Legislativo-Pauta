// Regras da inteligência de contratos. Seguem o motor existente (lib/financas/regras/motor.ts): nascem "proposta",
// só geram apontamento depois de aprovadas pelo controlador e só dizem que há algo a conferir.
import type { Achado, DefRegra, Evidencia } from '@/lib/financas/regras/motor';
import type { DbPrefeitura } from '@/lib/financas/db';
import { brl, pctBp } from '@/lib/financas/dinheiro';
import { diasAte } from '@/lib/financas/painel/contratos';
import { anoInicial, carregarContratos, emLotes, fonteLida, ultimaComparacao, type ContratoCompleto } from './dados';
import { valorPorTermos } from './conciliacao';
import { diasUteis, ehContratacaoDireta, ehDispensa, ehObra, limiteDispensa } from './legal';
import { pagamentosCoincidentes, type PagamentoAnalise } from './pagamentos';
import { agruparPorObjeto } from './semelhanca';
import { ehPublicaOuConcessionaria, mascarar, normalizar, palavras } from './texto';
import { alcancaMunicipio, divergenciasPncp, sancaoVigente } from './fontes';

export const LEI = 'https://www.planalto.gov.br/ccivil_03/_ato2019-2022/2021/lei/L14133.htm';
const LEI4320 = 'https://www.planalto.gov.br/ccivil_03/leis/l4320.htm';
const PORTAL = 'Portal da Transparência', PNCP = 'PNCP';
/** Contratos do período analisado. As regras rodam em sequência com o mesmo cliente: uma leitura serve a todas por um minuto. */
const memoria = new WeakMap<object, { ate: number; dados: Promise<ContratoCompleto[]> }>();
export function base(db: DbPrefeitura, hoje = new Date()): Promise<ContratoCompleto[]> {
  const m = memoria.get(db);
  if (m && m.ate > Date.now()) return m.dados;
  const dados = anoInicial(db).then((desde) => carregarContratos(db, hoje, { desde }));
  memoria.set(db, { ate: Date.now() + 60_000, dados });
  dados.catch(() => memoria.delete(db));
  return dados;
}
export const data = (d: Date | null) => (d ? d.toISOString().slice(0, 10).split('-').reverse().join('/') : 'não informada');
export const nome = (c: { numero: string; ano: number; fornecedorNome: string }) => `Contrato ${c.numero}/${c.ano} (${c.fornecedorNome})`;
export const ev = (rotulo: string, valor: string, fonte = PORTAL): Evidencia => ({ rotulo, valor: mascarar(valor), fonte });
export const doContrato = (c: ContratoCompleto, codigo: string, a: Omit<Achado, 'chaveUnica' | 'entidade' | 'entidadeId'> & { sufixo?: string }): Achado => {
  const { sufixo, ...resto } = a;
  return { chaveUnica: `${codigo}:${c.idOrigem}${sufixo ? `:${sufixo}` : ''}`, entidade: 'contrato', entidadeId: String(c.id), ...resto };
};
/** Contratações em que é normal haver um contrato por fornecedor para o mesmo objeto. */
const VARIOS_FORNECEDORES = /\b(SHOW|ARTISTIC[AO]S?|ARTISTAS?|MUSICA(L|IS)|BANDAS?|AGRICULTURA FAMILIAR|AGRICULTOR(ES)?|CREDENCIAMENTO|CHAMADA PUBLICA)\b/;
/** Quantas vezes o prazo atual cabe no original. O original vem do PNCP; sem ele, supõe 12 meses. */
export function vezesDoPrazo(c: { inicio: Date | null; fim: Date | null; pncp: { inicio: Date | null; fim: Date | null } | null }): number {
  if (!c.inicio || !c.fim) return 1;
  const dias = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 86400000, atual = dias(c.inicio, c.fim);
  const original = c.pncp?.inicio && c.pncp.fim && c.pncp.fim < c.fim ? dias(c.pncp.inicio, c.pncp.fim) : 365;
  return original < 30 || atual <= original * 1.05 ? 1 : atual / original;
}
const semPncp = async (db: DbPrefeitura, fonte = 'pncp') => ((await fonteLida(db, fonte)) ? null : 'a coleta do PNCP ainda não rodou');
const semTermos = async (db: DbPrefeitura) => ((await semPncp(db, 'pncp_detalhes')) ?? ((await db.termoContrato.count()) ? null : 'nenhum termo aditivo coletado'));

export const REGRAS_CONTRATOS: DefRegra[] = [
  {
    codigo: 'IC01', versao: 1, gravidade: 'grave', titulo: 'Pago aparentemente acima do valor atualizado do contrato',
    baseLegal: 'Lei 14.133/2021, arts. 92, V, 124 e 125; Lei 4.320/1964, arts. 62 e 63', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Soma o que foi pago (líquido mais descontos) nos empenhos com vínculo confirmado e compara com o valor atual do contrato no portal. Quando o contrato foi renovado e o pago cabe na soma dos períodos, fica como atenção: o portal nem sempre soma as renovações.',
    condicoes: 'Contrato com valor informado e empenhos de vínculo confirmado.', dadosNecessarios: 'Valor atual, pagamentos e descontos.', excecoes: 'Reajuste ou aditivo ainda não refletido no cadastro do portal; contrato por estimativa.',
    parametrosPadrao: { toleranciaPct: 1 },
    async avaliar(db, p) {
      return (await base(db)).filter((c) => c.valorAtual > 0n && !c.pncp?.receita && !/LEIL/i.test(c.modalidade) && c.conc.confirmado.pago * 10000n > c.valorAtual * BigInt(10000 + Math.round(Number(p.toleranciaPct ?? 0) * 100))).map((c) => doContrato(c, 'IC01', {
        gravidade: vezesDoPrazo(c) > 1 && c.conc.confirmado.pago * 100n <= c.valorAtual * BigInt(Math.round(vezesDoPrazo(c) * 100)) ? 'atencao' : undefined,
        resumo: `${nome(c)}: pago ${brl(c.conc.confirmado.pago)}, acima do valor atual de ${brl(c.valorAtual)}`, valorEncontrado: brl(c.conc.confirmado.pago - c.valorAtual), confianca: 'media',
        evidencias: [ev('Valor inicial', brl(c.valorInicial)), ev('Valor atual', brl(c.valorAtual), c.valorPelosItens ? 'itens da página do contrato no portal' : PORTAL), ev('Empenhado', brl(c.conc.confirmado.empenhado)), ev('Pago', brl(c.conc.confirmado.pago)), ...(vezesDoPrazo(c) > 1 ? [ev('Prazo', `${vezesDoPrazo(c).toFixed(1).replace('.', ',')} vezes o original`, 'cálculo pela vigência')] : []), ev('Empenhos', c.conc.confirmado.empenhos ? c.empenhos.filter((e) => e.certeza === 'alta').map((e) => e.numero).slice(0, 20).join(', ') : '')],
        limitacoes: ['Um aditivo ou reajuste pode não estar no cadastro do portal.', ...c.conc.limitacoes].join(' '),
      }));
    },
  },
  {
    codigo: 'IC02', versao: 1, gravidade: 'grave', titulo: 'Pagamentos que podem estar em duplicidade',
    baseLegal: 'Lei 4.320/1964, arts. 62 a 64', fonteJuridica: LEI4320, vigenteDesde: '1964-03-17',
    descricao: 'Procura pagamentos ao mesmo credor, de mesmo valor e em datas próximas. Só aponta quando o empenho pagou mais do que liquidou, quando dois empenhos da mesma unidade e projeto têm o mesmo histórico e fonte, ou quando o portal repete a mesma linha.',
    condicoes: 'Mesmo credor e valor, em até N dias, a partir do valor mínimo. Pessoal fica de fora.', dadosNecessarios: 'Pagamentos, liquidações, descontos e histórico do empenho.', excecoes: 'Parcelas com liquidação própria, gasto dividido entre secretarias, projetos ou fontes, estornos.',
    parametrosPadrao: { janelaDias: 10, valorMinimoReais: 1000 },
    async avaliar(db, p) {
      // tarifa bancária de centavos se repete no mesmo dia por natureza
      const minimo = BigInt(Math.round(Number(p.valorMinimoReais ?? 50) * 100));
      const pags = await db.pagamento.findMany({ where: { valor: { gt: 0 } }, select: { idOrigem: true, numero: true, data: true, valor: true, empenhoId: true } });
      // só busca o detalhe de quem repete credor e valor
      const emps = new Map((await db.empenho.findMany({ select: { id: true, numero: true, credorDoc: true, credorNome: true, contaDespesa: true, descricao: true, fonte: true, orgao: true, unidade: true, projeto: true } })).map((e) => [e.id, e]));
      const conta = new Map<string, number>();
      const k = (x: { empenhoId: number; valor: bigint }) => `${emps.get(x.empenhoId)?.credorDoc}|${x.valor}`;
      for (const x of pags) conta.set(k(x), (conta.get(k(x)) ?? 0) + 1);
      const alvo = pags.filter((x) => x.valor >= minimo && conta.get(k(x))! > 1), ids = [...new Set(alvo.map((x) => x.empenhoId))];
      const liqs = await emLotes(ids, (l) => db.liquidacao.findMany({ where: { empenhoId: { in: l } }, select: { empenhoId: true, valor: true, data: true } }));
      const ret = new Map((await emLotes(pags.filter((x) => ids.includes(x.empenhoId)).map((x) => x.idOrigem), (l) => db.retencaoLeitura.findMany({ where: { pagamentoIdOrigem: { in: l } } }))).map((r) => [r.pagamentoIdOrigem, r.total]));
      const det = new Map(ids.map((id) => [id, { ...emps.get(id)!, liquidacoes: [] as { valor: bigint; data: Date }[], totalPago: 0n, totalLiquidado: 0n }]));
      for (const l of liqs) { const d = det.get(l.empenhoId)!; d.liquidacoes.push(l); d.totalLiquidado += l.valor; }
      for (const x of pags) { const d = det.get(x.empenhoId); if (d) d.totalPago += x.valor + (ret.get(x.idOrigem) ?? 0n); }
      const analise: PagamentoAnalise[] = alvo.map((x) => ({ ...x, retido: ret.get(x.idOrigem) ?? null, empenho: det.get(x.empenhoId)! }));
      return pagamentosCoincidentes(analise, Number(p.janelaDias ?? 10)).map((c) => {
        const [a, b] = c.pagamentos;
        return {
          chaveUnica: `IC02:${a.idOrigem}:${b.idOrigem}`, entidade: 'empenho' as const, entidadeId: String(b.empenho.id),
          resumo: `${a.empenho.credorNome}: dois pagamentos de ${brl(a.valor)}, em ${data(a.data)} e ${data(b.data)} (${c.tipo === 'registro_repetido' ? 'possível linha repetida no portal' : 'possível duplicidade'})`,
          valorEncontrado: brl(b.valor), gravidade: c.tipo === 'registro_repetido' ? 'atencao' as const : undefined, confianca: c.tipo === 'registro_repetido' ? 'baixa' as const : 'media' as const,
          evidencias: [...c.pagamentos.map((x) => ev(`Pagamento ${x.numero}`, `${brl(x.valor)} em ${data(x.data)}, empenho ${x.empenho.numero}`)), ev('Motivo', c.motivo)],
          limitacoes: 'O portal não publica o número da nota fiscal no pagamento. A confirmação depende da ordem bancária e do documento fiscal.',
        };
      });
    },
  },
  {
    codigo: 'IC03', versao: 1, gravidade: 'grave', titulo: 'Alteração de valor acima do percentual legal',
    baseLegal: 'Lei 14.133/2021, arts. 125 e 126; Lei 8.666/1993, art. 65, §§ 1º e 2º (contratos antigos)', fonteJuridica: LEI, vigenteDesde: '1993-06-22',
    descricao: 'Com termos publicados no PNCP, soma só acréscimos e supressões e compara com o valor inicial (25%; 50% para acréscimo em reforma). Sem termos com valor, usa a soma dos itens da página do contrato no portal, que mostra o que foi acrescido: compara o valor por período, porque a renovação repete o valor do ano, e só trata como grave o que passa do limite mais uma folga para reajustes (P pontos).',
    condicoes: 'Valor inicial informado. Acréscimos e supressões são calculados em separado, sem compensar um com o outro.', dadosNecessarios: 'Valor inicial, valor atual e termos.', excecoes: 'Reajuste, repactuação, revisão e prorrogação não entram no limite; supressão por acordo entre as partes; a base correta é o valor inicial atualizado.',
    parametrosPadrao: { pct: 25, pctReforma: 50, reajustePontos: 15 },
    async avaliar(db, p) {
      const out: Achado[] = [];
      // Nova Lima costuma publicar o aditivo como arquivo do contrato, sem preencher o termo com os valores
      const arquivos = await db.documentoPublico.findMany({ where: { contratoId: { not: null }, OR: [{ tipo: { contains: 'Aditivo' } }, { tipo: { contains: 'Apostilamento' } }] }, select: { contratoId: true, titulo: true, tipo: true } });
      for (const c of await base(db)) {
        if (c.valorInicial <= 0n) continue;
        const arqs = arquivos.filter((a) => a.contratoId === c.id);
        const reforma = /\bREFORMA\b/i.test(c.objeto);
        const lim = BigInt(Math.round(Number(reforma ? p.pctReforma : p.pct) * 100)), limSup = BigInt(Math.round(Number(p.pct) * 100));
        // a soma dos itens do portal vale mais que os termos do PNCP: ali o "valor acrescido" às vezes repete o total do contrato
        const t = valorPorTermos(c.valorInicial, c.termos), comTermos = !c.valorPelosItens && c.termos.some((x) => x.acrescimoSupressao && x.valorAcrescido !== null);
        const anual = !!c.inicio && !!c.fim && c.fim.getTime() - c.inicio.getTime() <= 367 * 86400000, obra = ehObra(c);
        if (!comTermos && !c.valorPelosItens && (c.termos.length > 0 || !anual)) continue; // o aumento pode ser só prorrogação
        const mais = comTermos ? t.acrescimos : c.valorAtual - c.valorInicial, menos = comTermos ? t.supressoes : 0n;
        const bpMais = (mais * 10000n) / c.valorInicial, bpMenos = (menos * 10000n) / c.valorInicial;
        if (bpMais <= lim && bpMenos <= limSup) continue;
        const bp = bpMais > lim ? bpMais : bpMenos;
        // renovar por mais um ano repete o valor do ano, e o reajuste também entra na soma do portal: só é grave o que passa disso
        const vezes = vezesDoPrazo(c), semRenovacao = comTermos ? bp : (c.valorAtual * 1_000_000n) / (c.valorInicial * BigInt(Math.round(vezes * 100))) - 10_000n;
        const forte = comTermos || semRenovacao > lim + BigInt(Math.round(Number(p.reajustePontos ?? 15) * 100));
        out.push(doContrato(c, 'IC03', {
          resumo: `${nome(c)}: ${bpMais > lim ? 'acréscimo' : 'supressão'} de ${pctBp(bp)} sobre o valor inicial de ${brl(c.valorInicial)}`, valorEncontrado: pctBp(bp), confianca: forte && (obra || comTermos) ? 'media' : 'baixa', gravidade: forte ? undefined : 'atencao',
          evidencias: [ev('Valor inicial', brl(c.valorInicial)), ev('Valor atual', brl(c.valorAtual), c.valorPelosItens ? 'itens da página do contrato no portal' : PORTAL), ...(c.valorPelosItens ? [ev('Valor que a lista do portal mostra', brl(c.valorCadastro))] : []), ...(!comTermos && vezes > 1 ? [ev('Prazo', `${vezes.toFixed(1).replace('.', ',')} vezes o original: ${semRenovacao > 0n ? `por período, o valor subiu ${pctBp(semRenovacao)}` : 'por período, o valor não subiu'}`, 'cálculo pela vigência')] : []), ...(comTermos ? c.termos.map((x) => ev(`Termo ${x.numero}`, `${x.tipo}: ${x.valorAcrescido === null ? 'valor não informado' : brl(x.valorAcrescido)}`, PNCP)) : [ev('Termos', arqs.length ? `${arqs.length} arquivo(s) publicado(s), sem valores preenchidos: ${arqs.map((a) => a.titulo || a.tipo).join('; ')}` : 'nenhum termo publicado encontrado', PNCP)])],
          limitacoes: comTermos ? 'A lei usa o valor inicial atualizado, que não é publicado.' : `A soma do portal mistura acréscimo, reajuste, repactuação e renovação. Ler os termos antes de concluir: só o acréscimo tem limite.${bp > 100_000n ? ' Aumento de mais de 10 vezes: pode ser erro de digitação ou valor que depende de resultado (honorários de êxito, por exemplo).' : ''}`,
        }));
      }
      return out;
    },
  },
  {
    codigo: 'IC04', versao: 1, gravidade: 'atencao', titulo: 'Aditivos financeiros sucessivos',
    baseLegal: 'Lei 14.133/2021, arts. 124 a 126 e 132', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Aponta o contrato com N ou mais termos publicados que mudaram o valor.', condicoes: 'Termos publicados no PNCP.', dadosNecessarios: 'Termos com valor acrescido.', excecoes: 'Prorrogação anual de serviço contínuo. A lei não fixa número máximo de aditivos: N é critério de acompanhamento.',
    parametrosPadrao: { minimo: 3 }, semDados: semTermos,
    async avaliar(db, p) {
      return (await base(db)).flatMap((c) => {
        const ts = c.termos.filter((t) => t.valorAcrescido !== null && t.valorAcrescido !== 0n);
        return ts.length < Number(p.minimo ?? 3) ? [] : [doContrato(c, 'IC04', {
          resumo: `${nome(c)}: ${ts.length} termos mudaram o valor`, valorEncontrado: `${ts.length} termos`, confianca: 'alta',
          evidencias: ts.map((t) => ev(`Termo ${t.numero}`, `${t.tipo}, ${data(t.assinatura)}: ${brl(t.valorAcrescido!)}`, PNCP)), limitacoes: 'Só os termos publicados no PNCP são contados.',
        })];
      });
    },
  },
  {
    codigo: 'IC05', versao: 1, gravidade: 'atencao', titulo: 'Saldo elevado com o contrato perto do fim',
    baseLegal: 'Lei 14.133/2021, arts. 105, 107 e 111', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Contrato vigente que termina em até N dias e ainda tem mais de P% do valor sem empenho.', condicoes: 'Vínculo confirmado e empenhos coletados em todos os exercícios do contrato.', dadosNecessarios: 'Vigência, valor atual e empenhos.', excecoes: 'Contrato por estimativa ou sob demanda.',
    parametrosPadrao: { dias: 60, saldoPct: 50 },
    async avaliar(db, p) {
      const hoje = new Date();
      return (await base(db, hoje)).flatMap((c) => {
        if (!c.vigente || !c.fim || c.conc.situacao !== 'confirmada' || c.conc.cobertura !== 'completa' || c.conc.saldoContratual === null) return [];
        const d = diasAte(c.fim, hoje), bp = (c.conc.saldoContratual * 10000n) / c.valorAtual;
        if (d < 0 || d > Number(p.dias ?? 60) || bp <= BigInt(Math.round(Number(p.saldoPct ?? 50) * 100))) return [];
        return [doContrato(c, 'IC05', {
          sufixo: c.fim.toISOString().slice(0, 10), resumo: `${nome(c)} termina em ${data(c.fim)} com saldo estimado de ${brl(c.conc.saldoContratual)} (${pctBp(bp)})`, valorEncontrado: brl(c.conc.saldoContratual), confianca: 'media',
          evidencias: [ev('Fim da vigência', data(c.fim)), ev('Valor atual', brl(c.valorAtual)), ev('Empenhado', brl(c.conc.confirmado.empenhado))], limitacoes: ['O saldo é estimado.', ...c.conc.limitacoes].join(' '),
        })];
      });
    },
  },
  {
    codigo: 'IC06', versao: 1, gravidade: 'atencao', titulo: 'Contrato publicado no PNCP fora do prazo ou não localizado',
    baseLegal: 'Lei 14.133/2021, art. 94, I e II, e art. 183', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Conta os dias úteis entre a assinatura e a divulgação no PNCP: 20 para licitação e 10 para contratação direta. Também lista o contrato assinado a partir de 2024, já fora do prazo, que não foi localizado no PNCP.',
    condicoes: 'Contratos assinados depois de 30/12/2023.', dadosNecessarios: 'Data de assinatura, modalidade e contrato no PNCP.', excecoes: 'Contratação urgente (art. 94, § 1º); contrato de edital antigo regido pela lei anterior; feriados locais.',
    parametrosPadrao: { diasTolerancia: 0 }, semDados: semPncp,
    async avaliar(db, p) {
      const hoje = new Date(), out: Achado[] = [];
      for (const c of await base(db, hoje)) {
        if (c.regime.regime !== 'Lei 14.133/2021' || !c.assinatura || c.sumiuEm) continue;
        const prazo = ehContratacaoDireta(c.modalidade) ? 10 : 20, max = prazo + Number(p.diasTolerancia ?? 0);
        const pub = c.pncp?.publicadoEm ?? null, n = diasUteis(c.assinatura, pub ?? hoje);
        if (n <= max || (c.pncp && !pub)) continue;
        out.push(doContrato(c, 'IC06', {
          resumo: pub ? `${nome(c)}: assinado em ${data(c.assinatura)} e divulgado no PNCP em ${data(pub)} (${n} dias úteis; prazo ${prazo})` : `${nome(c)}: assinado em ${data(c.assinatura)} e não localizado no PNCP`,
          valorEncontrado: pub ? `${n} dias úteis` : 'não localizado', confianca: pub ? 'alta' : 'baixa',
          evidencias: [ev('Assinatura', data(c.assinatura)), ev('Modalidade', c.modalidade || 'não informada'), ev('Publicação no portal', `${data(c.publicacaoData)} ${c.publicacaoVeiculo}`), ev('PNCP', pub ? `${c.pncp!.numeroControle}, ${data(pub)}` : 'não localizado', PNCP)],
          limitacoes: pub ? 'Conta só feriados nacionais.' : 'Documento não localizado não prova que não foi publicado: o número ou o CNPJ podem ter sido informados de outro jeito.',
        }));
      }
      return out;
    },
  },
  {
    codigo: 'IC07', versao: 1, gravidade: 'atencao', titulo: 'Aditivo divulgado no PNCP fora do prazo',
    baseLegal: 'Lei 14.133/2021, art. 94 (alcança os aditamentos)', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Conta os dias úteis entre a assinatura e a divulgação de cada termo no PNCP. Usa os prazos do contrato (20 ou 10 dias úteis).', condicoes: 'Termo publicado no PNCP.', dadosNecessarios: 'Datas de assinatura e de publicação do termo.', excecoes: 'A lei não diz expressamente qual prazo vale para o aditivo: a leitura precisa ser confirmada pelo jurídico.',
    parametrosPadrao: { diasTolerancia: 0 }, semDados: semTermos,
    async avaliar(db, p) {
      return (await base(db)).filter((c) => c.regime.regime === 'Lei 14.133/2021').flatMap((c) => c.termos.flatMap((t) => {
        const prazo = ehContratacaoDireta(c.modalidade) ? 10 : 20;
        if (!t.assinatura || !t.publicadoEm) return [];
        const n = diasUteis(t.assinatura, t.publicadoEm);
        return n <= prazo + Number(p.diasTolerancia ?? 0) ? [] : [doContrato(c, 'IC07', {
          sufixo: String(t.id), resumo: `${nome(c)}: termo ${t.numero} assinado em ${data(t.assinatura)} e divulgado em ${data(t.publicadoEm)} (${n} dias úteis)`, valorEncontrado: `${n} dias úteis`, confianca: 'alta',
          evidencias: [ev(`Termo ${t.numero}`, `${t.tipo}: ${t.objeto.slice(0, 200)}`, PNCP)], limitacoes: 'Conta só feriados nacionais.',
        })];
      }));
    },
  },
  {
    codigo: 'IC08', versao: 1, gravidade: 'atencao', titulo: 'Possível sobreposição entre contratos',
    baseLegal: 'Lei 14.133/2021, arts. 5º, 11 e 18 (planejamento, economicidade e estudo da necessidade)', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Usa a comparação da tela Contratos semelhantes e aponta só os pares com objeto parecido, vigências coincidentes e a mesma unidade ou secretaria.', condicoes: 'Contratos do período analisado; 30 dias ou mais em comum.', dadosNecessarios: 'Objeto, vigência e secretaria (pelos empenhos).', excecoes: 'Lotes da mesma licitação, apresentações artísticas, chamadas da agricultura familiar e pares já justificados com documento.',
    parametrosPadrao: {},
    async avaliar(db) {
      const atuais = await db.semelhancaContrato.findMany({ where: { classificacao: 'sobreposicao', revisao: { not: 'justificavel' }, ultimaVezEm: await ultimaComparacao(db) } });
      if (!atuais.length) return [];
      const cs = new Map((await emLotes([...new Set(atuais.flatMap((x) => [x.contratoAId, x.contratoBId]))], (ids) => db.contrato.findMany({ where: { id: { in: ids } } }))).map((c) => [c.id, c]));
      return atuais.flatMap((x) => {
        const a = cs.get(x.contratoAId), b = cs.get(x.contratoBId);
        return !a || !b || [a, b].some((c) => VARIOS_FORNECEDORES.test(normalizar(c.objeto))) ? [] : [{
          chaveUnica: `IC08:${a.idOrigem}:${b.idOrigem}`, entidade: 'contrato' as const, entidadeId: String(b.id), confianca: 'baixa' as const,
          resumo: `${nome(a)} e ${nome(b)}: objetos semelhantes com vigências coincidentes`, valorEncontrado: pctBp(BigInt(x.textoBp), 0),
          evidencias: [ev(`Objeto ${a.numero}/${a.ano}`, a.objeto.slice(0, 400)), ev(`Objeto ${b.numero}/${b.ano}`, b.objeto.slice(0, 400)), ...(JSON.parse(x.sinais) as string[]).map((s) => ev('Elemento', s, 'comparação automática'))],
          limitacoes: 'A comparação é de texto. Quantidades e locais podem mostrar que os contratos se completam.',
        }];
      });
    },
  },
  {
    codigo: 'IC09', versao: 1, gravidade: 'atencao', titulo: 'Possível fracionamento em dispensas de objeto semelhante',
    baseLegal: 'Lei 14.133/2021, art. 75, I, II e § 1º (valores atualizados por decreto a cada ano); Lei 8.666/1993, arts. 23, § 5º, e 24, I e II (contratos antigos)', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Junta, no mesmo exercício, os contratos por dispensa com objetos semelhantes e compara a soma com o limite que valia na data de cada um. Resultado: POSSÍVEL FRACIONAMENTO: NECESSITA ANÁLISE.', condicoes: 'Dois ou mais processos de dispensa no ano, cada um dentro do limite.', dadosNecessarios: 'Modalidade, assinatura, objeto e valor inicial.', excecoes: 'Dispensa por outro inciso do art. 75 (emergência, entidade pública etc.); manutenção de veículos até o valor do § 7º; unidades gestoras diferentes; limites em dobro do § 2º.',
    parametrosPadrao: { semelhancaPct: 60 },
    async avaliar(db, p) {
      const cs = (await base(db)).filter((c) => ehDispensa(c.modalidade) && !/CHAMADA/i.test(c.modalidade) && c.assinatura && c.valorInicial > 0n && palavras(c.objeto).length > 1 && !/LOCACAO|LOCAÇÃO|ALUGUEL/i.test(c.objeto));
      const out: Achado[] = [];
      for (const ano of new Set(cs.map((c) => c.assinatura!.getUTCFullYear()))) {
        for (const todos of agruparPorObjeto(cs.filter((c) => c.assinatura!.getUTCFullYear() === ano), Number(p.semelhancaPct ?? 60) / 100)) {
          if (todos.length < 2) continue;
          const ordenados = [...todos].sort((a, b) => a.assinatura!.getTime() - b.assinatura!.getTime() || a.id - b.id);
          const l = limiteDispensa(ordenados.at(-1)!.assinatura!);
          if (!l) continue;
          const porValor = ordenados.every((c) => /POR VALOR/i.test(c.modalidade)), obra = ordenados.some((c) => ['Obras e engenharia', 'Manutenção de veículos'].includes(c.categoria)), limite = obra ? l.obras : l.demais;
          // um processo com vários vencedores é uma dispensa só; processo que passa do limite sozinho usa outra hipótese legal
          const porProcesso = new Map<string, bigint>(), chave = (c: (typeof todos)[number]) => c.processo || `contrato ${c.id}`;
          for (const c of todos) porProcesso.set(chave(c), (porProcesso.get(chave(c)) ?? 0n) + c.valorInicial);
          const g = ordenados.filter((c) => porProcesso.get(chave(c))! <= limite), processos = new Set(g.map(chave)).size;
          const total = g.reduce((s, c) => s + c.valorInicial, 0n);
          if (processos < 2 || total <= limite) continue;
          const perto = g.filter((c) => c.valorInicial <= limite && c.valorInicial * 100n >= limite * 80n).length, forn = new Set(g.map((c) => c.fornecedorDoc)).size;
          out.push(doContrato(g[0], 'IC09', {
            sufixo: String(ano), resumo: `POSSÍVEL FRACIONAMENTO: NECESSITA ANÁLISE. ${processos} processos de dispensa com objeto semelhante em ${ano} somam ${brl(total)} (limite ${brl(limite)})`, valorEncontrado: brl(total), confianca: porValor ? 'media' : 'baixa',
            evidencias: [...g.map((c) => ev(`${c.numero}/${c.ano}, ${data(c.assinatura)}`, `${brl(c.valorInicial)} · ${c.fornecedorNome} · ${c.secretaria ?? 'secretaria não identificada'} · ${c.objeto.slice(0, 160)}`)), ev('Limite aplicado', `${brl(limite)} (${l.norma})`, 'Planalto'), ev('Perto do limite', `${perto} contrato(s) entre 80% e 100%`), ev('Fornecedores', String(forn))],
            limitacoes: `${porValor ? 'O portal informa dispensa por valor, mas não a unidade gestora.' : 'O portal não informa o inciso de todas as dispensas nem a unidade gestora.'}${l.conferir ? ' Conferir se há decreto mais novo com outro limite.' : ''}`,
          }));
        }
      }
      return out;
    },
  },
  {
    codigo: 'IC10', versao: 1, gravidade: 'atencao', titulo: 'Portal da Transparência e PNCP informam dados diferentes',
    baseLegal: 'Lei 12.527/2011, arts. 6º, II, 7º, IV, e 8º (informação íntegra, autêntica e atualizada)', fonteJuridica: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm', vigenteDesde: '2012-05-16',
    descricao: 'Compara o mesmo contrato nas duas fontes: valor inicial, datas de assinatura e de vigência.', condicoes: 'Relação confirmada entre os dois registros.', dadosNecessarios: 'Contrato nas duas fontes.', excecoes: 'Aditivo já lançado em uma fonte e ainda não na outra.',
    parametrosPadrao: {}, semDados: semPncp,
    async avaliar(db) {
      return (await base(db)).flatMap((c) => {
        const ds = c.pncp ? divergenciasPncp(c, c.pncp, c.termos) : [], prorrogado = ds.length === 1 && ds[0].campo === 'fim da vigência' && c.fim! > c.pncp!.fim!;
        return !ds.length ? [] : [doContrato(c, 'IC10', {
          resumo: `${nome(c)}: ${ds.map((d) => d.campo).join(', ')} diferente(s) entre as fontes`, valorEncontrado: ds.map((d) => `${d.campo}: ${d.portal} × ${d.pncp}`).join('; '), confianca: prorrogado ? 'media' : 'alta',
          evidencias: ds.flatMap((d) => [ev(d.campo, d.portal), ev(d.campo, d.pncp, PNCP)]), limitacoes: prorrogado ? 'O portal mostra um fim posterior: pode ser prorrogação que o PNCP ainda não reflete. O sistema não diz qual fonte está certa.' : 'O sistema não diz qual fonte está certa.',
        })];
      });
    },
  },
  {
    codigo: 'IC11', versao: 1, gravidade: 'grave', titulo: 'Fornecedor com sanção vigente que pode alcançar o município',
    baseLegal: 'Lei 14.133/2021, arts. 14, III, 91, § 4º, e 156, §§ 4º e 5º', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Cruza os fornecedores com o CEIS e o CNEP. Aponta sanção que possa alcançar Nova Lima e que esteja em vigor com o contrato vigente, ou que estava em vigor no dia da assinatura.', condicoes: 'Sanção em vigor hoje (contrato vigente) ou na data da assinatura.', dadosNecessarios: 'CNPJ, tipo, vigência e abrangência da sanção.', excecoes: 'Impedimento aplicado por outro ente vale só para ele (art. 156, § 4º); sanção posterior à assinatura não encerra o contrato sozinha; decisão judicial suspendendo a sanção.',
    parametrosPadrao: {}, semDados: async (db) => ((await fonteLida(db, 'sancoes')) ? null : 'a coleta do CEIS e do CNEP ainda não rodou'),
    async avaliar(db) {
      const hoje = new Date(), ss = (await db.sancaoFornecedor.findMany({ where: { sumiuEm: null } })).filter((s) => alcancaMunicipio(s) !== 'nao');
      if (!ss.length) return [];
      return (await base(db, hoje)).flatMap((c) => ss.filter((s) => s.documento === c.fornecedorDoc && ((c.vigente && sancaoVigente(s, hoje)) || (c.assinatura && s.inicio && sancaoVigente(s, c.assinatura)))).map((s) => doContrato(c, 'IC11', {
        sufixo: `${s.cadastro}-${s.codigo}`, resumo: `${nome(c)}: fornecedor consta no ${s.cadastro} (${s.categoria}), de ${data(s.inicio)} a ${data(s.fim)}`, valorEncontrado: s.categoria, confianca: alcancaMunicipio(s) === 'sim' ? 'media' : 'baixa',
        gravidade: alcancaMunicipio(s) === 'sim' ? undefined : 'atencao',
        evidencias: [ev('Sanção', s.categoria, s.cadastro), ev('Órgão', `${s.orgao} ${s.uf}`, s.cadastro), ev('Abrangência', s.abrangencia || 'não informada', s.cadastro), ev('Fundamento', s.fundamento || 'não informado', s.cadastro), ev('Assinatura do contrato', data(c.assinatura))],
        limitacoes: 'O registro não significa, sozinho, que a contratação estava proibida. O alcance depende da análise jurídica.',
      })));
    },
  },
  {
    codigo: 'IC12', versao: 1, gravidade: 'atencao', titulo: 'Empenho cita contrato que não aparece no portal',
    baseLegal: 'Lei 14.133/2021, arts. 91, 94 e 95; Lei 4.320/1964, arts. 60 e 61', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'O histórico do empenho cita um número de contrato, mas não há contrato com esse número para o mesmo CNPJ. Agrupa por credor e contrato citado.', condicoes: 'Histórico com número e ano do contrato.', dadosNecessarios: 'Histórico do empenho e lista de contratos.', excecoes: 'Contrato de outro órgão, número digitado errado, consórcio com outro CNPJ, contrato antigo fora do portal.',
    parametrosPadrao: { valorMinimoReais: 0 },
    async avaliar(db, p) {
      const [es, cs] = await Promise.all([db.empenho.findMany({ where: { contratoCitado: { not: null } }, select: { id: true, numero: true, data: true, credorDoc: true, credorNome: true, contratoCitado: true, valor: true, anulado: true, orgao: true } }), db.contrato.findMany({ select: { numero: true, ano: true, fornecedorDoc: true } })]);
      const existe = new Set(cs.map((c) => `${c.fornecedorDoc}|${Number(c.numero)}/${c.ano}`)), numeros = new Set(cs.map((c) => `${Number(c.numero)}/${c.ano}`));
      const g = new Map<string, typeof es>();
      for (const e of es) { const k = `${e.credorDoc}|${e.contratoCitado}`; if (e.credorDoc && !existe.has(k)) g.set(k, [...(g.get(k) ?? []), e]); }
      return [...g].flatMap(([k, l]) => {
        const total = l.reduce((s, e) => s + e.valor - e.anulado, 0n);
        if (total <= BigInt(Math.round(Number(p.valorMinimoReais ?? 0) * 100))) return [];
        const outro = numeros.has(l[0].contratoCitado!);
        return [{
          chaveUnica: `IC12:${k}`, entidade: 'empenho' as const, entidadeId: String(l[0].id), confianca: outro ? 'baixa' as const : 'media' as const,
          resumo: `${l[0].credorNome}: ${l.length} empenho(s) citam o contrato ${l[0].contratoCitado}, não localizado no portal para este CNPJ (${brl(total)})`, valorEncontrado: brl(total),
          evidencias: [...l.slice(0, 15).map((e) => ev(`Empenho ${e.numero}`, `${data(e.data)} · ${brl(e.valor - e.anulado)} · ${e.orgao}`)), ...(outro ? [ev('Observação', 'existe contrato com esse número, mas de outro CNPJ')] : [])],
          limitacoes: 'Não localizado no portal não prova que o contrato não existe.',
        }];
      });
    },
  },
  {
    codigo: 'IC13', versao: 1, gravidade: 'atencao', titulo: 'Vigência total acima do prazo máximo de referência',
    baseLegal: 'Lei 14.133/2021, arts. 106, 107 e 111; Lei 8.666/1993, art. 57, II e § 4º (contratos antigos)', fonteJuridica: LEI, vigenteDesde: '1993-06-22',
    descricao: 'Compara a duração total com 10 anos (lei nova) ou 60 meses mais 12 excepcionais (lei antiga). No período em que as duas leis valiam, usa o prazo maior.', condicoes: 'Contrato com início e fim.', dadosNecessarios: 'Vigência e data de assinatura.', excecoes: 'Obra por escopo, locação de imóvel, concessão, contrato que gera receita e os casos dos arts. 108 a 114.',
    parametrosPadrao: { anosLeiNova: 10, mesesLeiAntiga: 72 },
    async avaliar(db, p) {
      return (await base(db)).flatMap((c) => {
        if (!c.inicio || !c.fim || c.pncp?.receita || ehPublicaOuConcessionaria(c.fornecedorNome) || /\bSPE\b|CONCESSAO|CONCESSÃO|PARCERIA P[UÚ]BLICO/i.test(`${c.fornecedorNome} ${c.objeto} ${c.tipo}`) || ['Locação de imóvel', 'Obras e engenharia'].includes(c.categoria)) return [];
        const meses = (c.fim.getUTCFullYear() - c.inicio.getUTCFullYear()) * 12 + c.fim.getUTCMonth() - c.inicio.getUTCMonth() + (c.fim.getUTCDate() > c.inicio.getUTCDate() + 1 ? 1 : 0);
        const max = c.regime.regime === 'Lei 8.666/1993' ? Number(p.mesesLeiAntiga ?? 72) : Number(p.anosLeiNova ?? 10) * 12;
        return meses <= max ? [] : [doContrato(c, 'IC13', {
          resumo: `${nome(c)}: vigência de ${meses} meses, de ${data(c.inicio)} a ${data(c.fim)} (referência ${max})`, valorEncontrado: `${meses} meses`, confianca: c.regime.confirmado ? 'media' : 'baixa',
          evidencias: [ev('Início', data(c.inicio)), ev('Fim', data(c.fim)), ev('Regime', `${c.regime.regime}: ${c.regime.motivo}`, 'dedução pela data')], limitacoes: 'O portal não informa se o serviço é contínuo nem o regime jurídico.',
        })];
      });
    },
  },
  {
    codigo: 'IC14', versao: 1, gravidade: 'atencao', titulo: 'Documento do contrato não localizado nas fontes públicas',
    baseLegal: 'Lei 12.527/2011, art. 8º, § 1º, IV; Lei 14.133/2021, arts. 91 e 94', fonteJuridica: 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm', vigenteDesde: '2012-05-16',
    descricao: 'Contrato em que o portal informa não haver documento anexado e que também não tem arquivo no PNCP. Os encerrados saem somados por exercício.', condicoes: 'O portal informa expressamente a falta do anexo.', dadosNecessarios: 'Indicação de documento no portal e arquivos do PNCP.', excecoes: 'Documento publicado em outro endereço oficial.',
    parametrosPadrao: {}, semDados: async (db) => ((await db.contrato.count({ where: { possuiDocumento: { not: null } } })) ? null : 'o portal ainda não foi lido com a indicação de documento'),
    async avaliar(db) {
      const docs = new Set((await db.documentoPublico.findMany({ where: { fonte: { in: ['pncp', 'portal'] }, contratoId: { not: null } }, select: { contratoId: true } })).map((d) => d.contratoId));
      const faltam = (await base(db)).filter((c) => c.possuiDocumento === false && !docs.has(c.id)), antigos = new Map<number, ContratoCompleto[]>();
      for (const c of faltam) if (!c.vigente) antigos.set(c.ano, [...(antigos.get(c.ano) ?? []), c]);
      return [
        ...faltam.filter((c) => c.vigente).map((c) => doContrato(c, 'IC14', {
          resumo: `${nome(c)}: documento não localizado nas fontes consultadas`, valorEncontrado: 'não localizado', confianca: 'media',
          evidencias: [ev('Documento anexado', 'o portal informa que não há'), ev('Arquivos', c.pncp ? 'nenhum arquivo listado' : 'contrato não relacionado ao PNCP', PNCP)], limitacoes: 'O documento pode existir no processo administrativo.',
        })),
        // encerrados: um apontamento por exercício, para não afogar o que ainda dá para corrigir
        ...[...antigos].map(([ano, cs]) => ({
          chaveUnica: `IC14:encerrados:${ano}`, entidade: 'indicador' as const, entidadeId: String(ano), confianca: 'media' as const,
          resumo: `${cs.length} contrato(s) encerrado(s) de ${ano} sem documento localizado nas fontes consultadas`, valorEncontrado: `${cs.length} contrato(s)`,
          evidencias: cs.slice(0, 40).map((c) => ev(`${c.numero}/${c.ano}`, `${c.fornecedorNome} · ${brl(c.valorAtual)}`)), limitacoes: 'Os documentos podem existir nos processos administrativos.',
        })),
      ];
    },
  },
  {
    codigo: 'IC15', versao: 1, gravidade: 'atencao', titulo: 'Diferença de preços que merece análise',
    baseLegal: 'Lei 14.133/2021, arts. 11, III, e 23', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Compara o preço unitário homologado de itens com a mesma descrição e a mesma unidade de medida, em compras do município com até 12 meses entre si. Aponta quando o maior passa o menor em mais de N%.', condicoes: 'Descrição e unidade iguais depois de normalizadas.', dadosNecessarios: 'Itens das contratações no PNCP.', excecoes: 'Marca, quantidade, prazo e local de entrega diferentes; variação de mercado. Os preços não são corrigidos por índice.',
    parametrosPadrao: { diferencaPct: 50 }, semDados: async (db) => ((await db.itemContratacao.count()) ? null : 'nenhum item de contratação coletado no PNCP'),
    async avaliar(db, p) {
      const { compararPrecos } = await import('./precos');
      return compararPrecos(await db.itemContratacao.findMany(), Number(p.diferencaPct ?? 50)).map((g) => ({
        chaveUnica: `IC15:${g.chave}`, entidade: 'indicador' as const, entidadeId: g.maior.numeroCompra, confianca: 'baixa' as const,
        resumo: `DIFERENÇA DE PREÇOS QUE MERECE ANÁLISE. ${g.maior.descricao.slice(0, 120)}: de R$ ${g.menor.valorUnitario} a R$ ${g.maior.valorUnitario} por ${g.maior.unidade} (${g.pct}% de diferença)`, valorEncontrado: `${g.pct}%`,
        evidencias: g.itens.slice(0, 15).map((i) => ev(`Compra ${i.numeroCompra}, item ${i.item}`, `R$ ${i.valorUnitario} × ${i.quantidade} ${i.unidade}, ${data(i.data)}`, PNCP)), limitacoes: 'Compara só o texto da descrição e a unidade. Quantidade e características técnicas podem explicar a diferença.',
      }));
    },
  },
  {
    codigo: 'IC16', versao: 1, gravidade: 'atencao', titulo: 'Mudança expressiva no valor publicado do contrato',
    baseLegal: 'Lei 14.133/2021, arts. 94, 124 e 125; Lei 12.527/2011, art. 7º, IV', fonteJuridica: LEI, vigenteDesde: '2021-04-01',
    descricao: 'Usa o histórico de coletas: aponta quando o valor atual do contrato mudou mais de N% de uma coleta para outra.', condicoes: 'Contrato já conhecido em coleta anterior.', dadosNecessarios: 'Histórico de alterações.', excecoes: 'Correção de digitação e prorrogação com novo valor anual.',
    parametrosPadrao: { pct: 25 }, semDados: async (db) => ((await db.alteracaoRegistro.count()) ? null : 'ainda não há duas coletas para comparar'),
    async avaliar(db, p) {
      const { centavos } = await import('@/lib/financas/dinheiro');
      const ms = await db.alteracaoRegistro.findMany({ where: { entidade: 'contrato', tipo: 'alterado', campo: 'valor atual' }, orderBy: { id: 'asc' } });
      const cs = new Map((await emLotes([...new Set(ms.map((m) => m.contratoId!))], (ids) => db.contrato.findMany({ where: { id: { in: ids } } }))).map((c) => [c.id, c]));
      return ms.flatMap((m) => {
        const c = cs.get(m.contratoId!), a = centavos(m.anterior), n = centavos(m.novo);
        if (!c || a <= 0n) return [];
        const bp = ((n - a) * 10000n) / a;
        return (bp < 0n ? -bp : bp) <= BigInt(Math.round(Number(p.pct ?? 25) * 100)) ? [] : [{
          chaveUnica: `IC16:${m.id}`, entidade: 'contrato' as const, entidadeId: String(c.id), confianca: 'alta' as const,
          resumo: `${nome(c)}: o valor publicado passou de ${m.anterior} para ${m.novo} (${pctBp(bp)}) em ${data(m.identificadaEm)}`, valorEncontrado: pctBp(bp),
          evidencias: [ev('Antes', m.anterior), ev('Depois', m.novo), ev('Percebido em', data(m.identificadaEm))], limitacoes: 'Mostra a mudança no cadastro. O motivo está no termo ou no processo.',
        }];
      });
    },
  },
];
