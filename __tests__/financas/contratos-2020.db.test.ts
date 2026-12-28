// Carga dos exercícios anteriores, página dos contratos e sinais de favorecimento, com banco. TODOS OS DADOS SÃO SINTÉTICOS (prefeituras de teste).
import { beforeAll, describe, expect, it } from 'vitest';
import { coberturaPorAno, coletarAnteriores, retencoesDosContratos } from '@/lib/financas/coleta/anteriores';
import { ligarContratosEmpenhos } from '@/lib/financas/coleta/ligacoes';
import type { Conector } from '@/lib/financas/conectores/tipos';
import { carregarContratos } from '@/lib/financas/contratos/dados';
import { coletarPaginasContratos } from '@/lib/financas/contratos/portal';
import { dbDa, prismaSistema } from '@/lib/financas/db';
import { executarRegras, REGRAS } from '@/lib/financas/regras/motor';

const P = 'c2020-teste', OUTRA = 'c2020-outra', HOJE = new Date('2022-06-15T12:00:00Z');
const d = (s: string) => new Date(`${s}T00:00:00Z`);
const db = dbDa(P);
let seq = 700000;
const contrato = (o: object) => db.contrato.create({ data: { prefeituraId: P, idOrigem: ++seq, numero: String(seq).slice(-4), ano: 2021, publicacaoVeiculo: '', objeto: 'TESTE SINTETICO', tipo: '', situacao: 'Contrato Expirado', valorInicial: 1000_00n, valorAtual: 1000_00n, processo: `${seq}/2021`, modalidade: 'PREGAO', fornecedorDoc: '11111111000111', fornecedorNome: 'EMPRESA TESTE', assinatura: d('2021-03-01'), inicio: d('2021-03-01'), fim: d('2022-02-28'), ...o } });
const gravarEmpenho = (id: number, o: object = {}) => db.empenho.upsert({ where: { prefeituraId_idOrigem: { prefeituraId: P, idOrigem: id } }, update: {}, create: { prefeituraId: P, idOrigem: id, numero: String(id), ano: 2021, data: d('2021-03-10'), tipo: 'GLOBAL', orgao: 'OBRAS', unidade: '', processo: '', natureza: '', fonte: '', funcao: '', subfuncao: '', programa: '', projeto: '', aLiquidar: 0n, aPagar: 0n, credorDoc: '11111111000111', credorNome: 'EMPRESA TESTE', descricao: 'DESPESA TESTE', contaDespesa: '339039', valor: 100_00n, anulado: 0n, contratoCitado: null, ...o } });
const achados = async (codigo: string) => { const r = REGRAS.find((x) => x.codigo === codigo)!; return r.avaliar(db, r.parametrosPadrao); };

beforeAll(async () => {
  for (const id of [P, OUTRA]) await prismaSistema.prefeitura.upsert({ where: { id }, update: {}, create: { id, nome: `TESTE ${id}`, uf: 'MG', ibge: 78, conector: 'arquivo', conectorConfig: '{}' } });
});

describe('exercícios anteriores', () => {
  const ids = (ano: number, mes: number) => [ano * 1000 + mes];
  let listados: string[] = [], lidos: number[] = [], falhar = new Set<number>(), mentir = '', emBranco = false, semPagina = new Set<number>();
  const con = { idsEmpenhosDoMes: async (ano: number, mes: number) => { listados.push(`${ano}/${mes}`); if (emBranco) return { ids: [], totalInformado: 0 }; return { ids: ids(ano, mes), totalInformado: mentir === `${ano}/${mes}` ? 9 : 1 }; }, empenho: async (id: number) => { lidos.push(id); if (falhar.has(id)) throw new Error('fora do ar'); return semPagina.has(id) ? null : { idOrigem: id }; }, retencoesDoPagamento: async () => [] } as unknown as Conector;
  const rodar = (ate = Date.now() + 60_000) => coletarAnteriores(db, con, { desde: 2020, ate, hoje: HOJE, pausaMs: 0, gravar: async (e) => { await gravarEmpenho(e.idOrigem, { ano: Math.floor(e.idOrigem / 1000) }); } });

  it('sem tempo não lê nada; lista que não fecha com o total do portal não é aceita', async () => {
    await rodar(Date.now() - 1);
    expect(listados).toHaveLength(0);
    mentir = '2021/3';
    expect(JSON.stringify(await rodar())).toMatch(/incompleta: 1 de 9/);
    mentir = '';
    expect((await coberturaPorAno(db, 2020, HOJE)).find((x) => x.ano === 2021)).toMatchObject({ completo: false, total: null });
  });
  it('portal em atualização mostra tudo em branco: nada conta como lido', async () => {
    emBranco = true;
    expect(JSON.stringify(await rodar())).toMatch(/veio vazia/);
    emBranco = false;
  });
  it('continua do mês em que parou e guarda só o que faltou', async () => {
    listados = []; falhar = new Set([2021005]); semPagina = new Set([2021007]);
    await rodar();
    expect(listados[0]).toBe('2021/3');
    expect((await coberturaPorAno(db, 2020, HOJE)).find((x) => x.ano === 2021)).toMatchObject({ completo: false, total: 12, guardados: 10 });
    falhar.clear(); semPagina.clear(); listados = []; lidos = [];
    await rodar();
    expect(lidos[0]).toBe(2021005);
    expect(listados.every((x) => x.startsWith('2020/'))).toBe(true);
    expect((await coberturaPorAno(db, 2020, HOJE)).map((x) => [x.ano, x.completo, x.guardados])).toEqual([[2022, false, 0], [2021, true, 12], [2020, true, 12]]);
  });
  it('desconto vazio com o portal em branco não é guardado', async () => {
    const e = await gravarEmpenho(++seq, { ano: 2022 }), c = await contrato({ detalheLidoEm: HOJE });
    await db.ligacaoContratoEmpenho.create({ data: { prefeituraId: P, contratoId: c.id, empenhoId: e.id, certeza: 'alta', motivo: 'teste' } });
    await db.pagamento.create({ data: { prefeituraId: P, empenhoId: e.id, idOrigem: ++seq, numero: '1', data: d('2022-02-10'), valor: 50_00n } });
    const ler = () => retencoesDosContratos(db, P, con, { ate: Date.now() + 60_000, pausaMs: 0 });
    semPagina = new Set([e.idOrigem]);
    expect(await ler()).toMatchObject({ lidos: 0, falhas: 1 });
    semPagina.clear();
    expect(await ler()).toMatchObject({ lidos: 1, falhas: 0 });
    await db.contrato.delete({ where: { id: c.id } });
  });
  it('ano completo não é lido de novo e a outra prefeitura não vê nada', async () => {
    listados = []; lidos = [];
    await rodar();
    expect([listados, lidos]).toEqual([[], []]);
    expect((await coberturaPorAno(dbDa(OUTRA), 2020, HOJE)).every((x) => x.guardados === 0 && !x.completo)).toBe(true);
  });
});

describe('página do contrato e vínculo', () => {
  it('guarda itens e despesas, liga o empenho com prova, não relê encerrado e registra a mudança', async () => {
    const c = await contrato({ situacao: 'Contrato Vigente', fim: d('2030-01-01') }), texto = 'DESPESA SINTETICA LISTADA NA PAGINA DO CONTRATO DE TESTE';
    const e = await gravarEmpenho(++seq, { descricao: texto, data: d('2021-04-01'), valor: 333_00n });
    let total = 1500_00n, leituras = 0;
    const con = { detalheContrato: async () => { leituras++; return { itens: [{ idOrigem: 1, descricao: 'ITEM', grupo: '', qtdAnterior: '1', qtdAtual: '1', unitarioAnterior: '1', unitarioAtual: '1', totalAnterior: 1000_00n, totalAtual: total }], dotacoes: [{ idOrigem: 1, data: d('2021-04-01'), valor: 333_00n, descricao: texto, orgao: '', unidade: '', elemento: '' }], anexos: [{ idOrigem: 5, data: null, titulo: 'CONTRATO', tipo: 'Contrato' }] }; } } as unknown as Conector;
    const ler = (hoje: string) => coletarPaginasContratos(db, P, con, null, { hoje: d(hoje), pausaMs: 0 });
    expect(await ler('2022-06-15')).toMatchObject({ lidos: 1, falhas: 0 });
    await ligarContratosEmpenhos(db, P);
    expect(await db.ligacaoContratoEmpenho.findFirst({ where: { empenhoId: e.id } })).toMatchObject({ contratoId: c.id, certeza: 'alta' });
    expect((await carregarContratos(db, HOJE, { ids: [c.id] }))[0]).toMatchObject({ valorAtual: 1500_00n, valorCadastro: 1000_00n });
    await ler('2022-06-16');
    expect(leituras).toBe(1);
    total = 1800_00n;
    await ler('2022-06-30');
    expect(await db.itemContrato.count({ where: { contratoId: c.id } })).toBe(1);
    expect(await db.documentoPublico.count({ where: { contratoId: c.id } })).toBe(1);
    expect(await db.alteracaoRegistro.findFirst({ where: { campo: 'valor dos itens' } })).toMatchObject({ contratoId: c.id });
    expect(await dbDa(OUTRA).itemContrato.count()).toBe(0);
  });
});

describe('sinais de favorecimento', () => {
  it('direta repetida, empresa recém-aberta, despesa antes da assinatura e repasse sem instrumento', async () => {
    const doc = '22222222000122';
    for (const m of ['01', '05', '09']) await contrato({ fornecedorDoc: doc, fornecedorNome: 'EMPRESA NOVA TESTE', modalidade: 'DISPENSA', assinatura: d(`2021-${m}-10`), valorInicial: 40_000_00n, valorAtual: 40_000_00n });
    await db.empresaFornecedor.create({ data: { prefeituraId: P, cnpj: doc, nome: 'EMPRESA NOVA TESTE', abertura: d('2020-12-01') } });
    const c = await contrato({ fornecedorDoc: '33333333000133', fornecedorNome: 'EMPRESA ADIANTADA TESTE', assinatura: d('2021-08-01') });
    const e = await gravarEmpenho(++seq, { credorDoc: '33333333000133', data: d('2021-05-01') });
    await db.ligacaoContratoEmpenho.create({ data: { prefeituraId: P, contratoId: c.id, empenhoId: e.id, certeza: 'alta', motivo: 'teste' } });
    await db.liquidacao.create({ data: { prefeituraId: P, empenhoId: e.id, idOrigem: ++seq, numero: '1', data: d('2021-05-10'), valor: 50_00n } });
    await gravarEmpenho(++seq, { credorDoc: '44444444000144', credorNome: 'ENTIDADE TESTE', contaDespesa: '335043', descricao: 'REPASSE MENSAL', valor: 90_000_00n });
    await gravarEmpenho(++seq, { credorDoc: '55555555000155', credorNome: 'ENTIDADE COM TERMO', contaDespesa: '335043', descricao: 'REPASSE TERMO DE FOMENTO 1/2021', valor: 90_000_00n });
    for (const [a, b] of [['2024-07-01', '2025-07-01'], ['2025-07-02', '2026-07-02']]) {
      for (const [fornecedorDoc, fornecedorNome, valor] of [['77777777000177', 'EMPRESA EMERGENCIAL TESTE', 200_000_00n], ['99999999000199', 'COMPRA PEQUENA TESTE', 500_00n]] as const)
        await contrato({ fornecedorDoc, fornecedorNome, modalidade: 'DISPENSA', objeto: 'LOCAÇÃO EMERGENCIAL DE VEÍCULOS', valorInicial: valor, valorAtual: valor, assinatura: d(a), inicio: d(a), fim: d(b) });
    }
    const longa = await contrato({ fornecedorDoc: '88888888000188', fornecedorNome: 'EMPRESA LONGA TESTE', modalidade: 'DISPENSA', objeto: 'LIMPEZA URBANA EM CARÁTER EMERGENCIAL', assinatura: d('2024-01-10'), inicio: d('2024-01-10'), fim: d('2025-07-10') });
    await gravarEmpenho(++seq, { credorDoc: '66666666000166', credorNome: 'EMPRESA INDENIZADA', descricao: 'INDENIZAÇÃO POR SERVIÇO PRESTADO SEM CONTRATO, AUTORIZADO POR CPF: 123.456.789-09', valor: 9_000_00n });
    await gravarEmpenho(++seq, { credorDoc: '66666666000166', credorNome: 'FOLHA DE RESCISAO TESTE', descricao: 'INDENIZAÇÃO DE FÉRIAS', valor: 9_000_00n });
    await gravarEmpenho(++seq, { credorDoc: '66666666000166', credorNome: 'EMPRESA INDENIZADA', descricao: 'INDENIZAÇÃO POR DESAPROPRIAÇÃO', valor: 9_000_00n });
    expect((await achados('IC18')).map((a) => a.chaveUnica)).toEqual([`IC18:${doc}`]);
    expect((await achados('IC19')).map((a) => a.valorEncontrado)).toEqual(['40 dias']);
    expect((await achados('IC25')).map((a) => a.entidadeId)).toEqual([String(c.id)]);
    expect((await achados('IC24')).map((a) => a.resumo).join()).toMatch(/^ENTIDADE TESTE/);
    const indenizados = await achados('IC26');
    expect(indenizados).toHaveLength(1);
    expect(JSON.stringify(indenizados[0].evidencias)).not.toContain('123.456.789-09');
    const emergenciais = await achados('IC27');
    expect(emergenciais).toHaveLength(2);
    expect(emergenciais.find((a) => a.entidadeId === String(longa.id))?.resumo).toMatch(/547 dias/);
    expect(emergenciais.some((a) => /depois de outra da mesma empresa/.test(a.resumo))).toBe(true);
  });
  it('nenhuma delas gera apontamento antes de aprovada', async () => {
    await executarRegras(P);
    expect(await db.apontamento.count({ where: { regraCodigo: { startsWith: 'IC' } } })).toBe(0);
    const novas = REGRAS.filter((r) => /^IC(1[7-9]|2\d)$/.test(r.codigo));
    expect(novas).toHaveLength(11);
    for (const r of novas) expect(r.baseLegal && r.descricao && r.excecoes && r.dadosNecessarios).toBeTruthy();
  });
});
