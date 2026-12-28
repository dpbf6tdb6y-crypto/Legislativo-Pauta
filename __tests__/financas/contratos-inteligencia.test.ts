// Inteligência de contratos: contas e comparações. TODOS OS DADOS DESTE ARQUIVO SÃO SINTÉTICOS (teste).
import { describe, expect, it, vi } from 'vitest';
import { conciliarContrato, NAO_CONFIRMADA, valorPorTermos, type EmpenhoFin } from '@/lib/financas/contratos/conciliacao';
import { limiteDispensa, diasUteis, regimeJuridico } from '@/lib/financas/contratos/legal';
import { contratosSemelhantes, type ContratoComparavel } from '@/lib/financas/contratos/semelhanca';
import { pagamentosCoincidentes, type PagamentoAnalise } from '@/lib/financas/contratos/pagamentos';
import { verificarDocumentos, qualidadeContrato } from '@/lib/financas/contratos/qualidade';
import { alcancaMunicipio, divergenciasPncp } from '@/lib/financas/contratos/fontes';
import { compararPrecos } from '@/lib/financas/contratos/precos';
import { numeroContrato, relacionar } from '@/lib/financas/contratos/coleta';
import { extrairCampos, textoLegivel } from '@/lib/financas/contratos/documentos';
import { lerSancoes } from '@/lib/financas/conectores/cgu';
import { conferirEndereco, lerPublico, FonteIndisponivel } from '@/lib/financas/conectores/publico';
import { lerContratoPncp, partesCompra } from '@/lib/financas/conectores/pncp';
import { planilha } from '@/lib/financas/contratos/planilha';
import { numerosCitados } from '@/lib/financas/coleta/ligacoes';
import { docVisivel, mascarar, palavras, unidadesCitadas } from '@/lib/financas/contratos/texto';
import * as XLSX from 'xlsx';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
let seq = 0;
const emp = (p: Partial<EmpenhoFin>): EmpenhoFin => ({ id: ++seq, idOrigem: seq, numero: `${seq}`, ano: 2025, data: d('2025-02-01'), tipo: 'GLOBAL', orgao: 'OBRAS', descricao: '', contaDespesa: '', valor: 100_00n, anulado: 0n, inconsistencia: null, liquidacoes: [], pagamentos: [], certeza: 'alta', motivo: 'cita o contrato', ...p });
const ev = (valor: bigint, dia = '2025-03-01') => ({ idOrigem: ++seq, data: d(dia), valor });
const contrato = { inicio: d('2025-01-10'), assinatura: d('2025-01-05'), valorInicial: 1000_00n, valorAtual: 1250_00n };
const HOJE = d('2026-06-30'), ANOS = new Set([2025, 2026]);

describe('conciliação contrato × empenho × liquidação × pagamento', () => {
  it('abate anulação e estorno, soma descontos e separa os exercícios (contrato plurianual)', () => {
    const p1 = ev(180_00n), p2 = ev(-30_00n);
    const c = conciliarContrato(contrato, [emp({ valor: 500_00n, anulado: 100_00n, liquidacoes: [ev(200_00n)], pagamentos: [p1, p2] }), emp({ ano: 2026, valor: 300_00n })], new Map([[p1.idOrigem, 20_00n], [p2.idOrigem, 0n]]), new Map(), ANOS, HOJE);
    expect(c.situacao).toBe('confirmada');
    expect(c.confirmado).toMatchObject({ empenhadoBruto: 800_00n, anulado: 100_00n, empenhado: 700_00n, liquidado: 200_00n, pagoLiquido: 150_00n, retido: 20_00n, pago: 170_00n });
    expect(c.porAno.map((a) => [a.ano, a.somas.empenhado])).toEqual([[2025, 400_00n], [2026, 300_00n]]);
    expect(c.saldoContratual).toBe(550_00n);
    expect(c.pendentePagamento).toBe(30_00n);
    expect(c.cobertura).toBe('completa');
  });
  it('restos a pagar cancelados saem do saldo de empenhos', () => {
    const e = emp({ valor: 500_00n, liquidacoes: [ev(200_00n)] });
    expect(conciliarContrato(contrato, [e], new Map(), new Map([[e.idOrigem, 250_00n]]), ANOS, HOJE).saldoEmpenhos).toBe(50_00n);
  });
  it('vínculo ambíguo não entra nos totais e recebe o rótulo', () => {
    const c = conciliarContrato(contrato, [emp({ certeza: 'media', valor: 900_00n })], new Map(), new Map(), ANOS, HOJE);
    expect(c.situacao).toBe(NAO_CONFIRMADA);
    expect(c.confirmado.empenhado).toBe(0n);
    expect(c.aConfirmar.empenhado).toBe(900_00n);
  });
  it('exercício não coletado e desconto não lido viram limitação, não zero calado', () => {
    const c = conciliarContrato({ ...contrato, inicio: d('2023-01-01') }, [emp({ pagamentos: [ev(10_00n)] })], new Map(), new Map(), ANOS, HOJE);
    expect(c.cobertura).toBe('parcial');
    expect(c.limitacoes.join(' ')).toMatch(/2023, 2024.*menores que os reais.*Descontos ainda não lidos/);
  });
  it('valor atualizado: acréscimo, supressão e reajuste separados; termo excluído não conta', () => {
    const t = (valorAcrescido: bigint | null, acrescimoSupressao: boolean, excluido = false) => ({ valorAcrescido, acrescimoSupressao, excluido });
    expect(valorPorTermos(1000_00n, [t(200_00n, true), t(-50_00n, true), t(30_00n, false), t(999_00n, true, true), t(null, false)])).toEqual({ acrescimos: 200_00n, supressoes: 50_00n, outras: 30_00n, atualizado: 1180_00n });
  });
  it('lê processo e edital citados no histórico do empenho', () => {
    expect(numerosCitados('REF. PROCESSO Nº 0396/2025, PREGÃO ELETRÔNICO 53/2025')).toEqual([{ tipo: 'processo', numero: '396/2025' }, { tipo: 'edital', numero: '53/2025' }]);
  });
});

describe('regras com data', () => {
  it('o limite de dispensa é o que valia no dia da contratação', () => {
    const v = (dia: string) => limiteDispensa(d(dia))?.demais;
    expect(v('2022-06-01')).not.toBe(v('2024-06-01'));
    expect(v('2024-12-31')).not.toBe(v('2025-01-02'));
    expect(limiteDispensa(d('2017-01-01'))).toBeNull();
  });
  it('contrato antigo segue a lei antiga e não vira Lei 14.133', () => {
    expect(regimeJuridico({ assinatura: d('2020-05-01') }).regime).toBe('Lei 8.666/1993');
    expect(regimeJuridico({ assinatura: d('2025-05-01') }).regime).toBe('Lei 14.133/2021');
    expect(regimeJuridico({ assinatura: d('2022-05-01') }).confirmado).toBe(false);
  });
  it('dias úteis pulam fim de semana e feriado nacional', () => { expect(diasUteis(d('2025-04-30'), d('2025-05-05'))).toBe(2); });
});

describe('contratos semelhantes', () => {
  const c = (id: number, objeto: string, x: Partial<ContratoComparavel> = {}): ContratoComparavel => ({ id, objeto, inicio: d('2026-01-01'), fim: d('2026-12-31'), processo: `${id}/2026`, edital: '', modalidade: 'PREGAO', fornecedorDoc: `${id}`, valorAtual: 1n, vigente: true, secretaria: 'EDUCACAO', ...x });
  const outros = ['Locação de veículos leves com motorista', 'Fornecimento de gêneros alimentícios para merenda', 'Pavimentação asfáltica de ruas', 'Assessoria contábil especializada', 'Aquisição de medicamentos básicos'].map((o, i) => c(50 + i, o));
  const A = 'Manutenção preventiva de aparelhos de ar-condicionado', B = 'Manutenção corretiva e preventiva de equipamentos de climatização';
  const par = (a: ContratoComparavel, b: ContratoComparavel) => contratosSemelhantes([a, b, ...outros]).find((p) => p.a === a.id && p.b === b.id);
  it('o exemplo do ar-condicionado aparece como possível sobreposição na mesma secretaria', () => { expect(par(c(1, A), c(2, B))?.classificacao).toBe('sobreposicao'); });
  it('nunca classifica sozinho como justificável; mesma licitação vira conferência; sucessão não é par; sem data é insuficiente', () => {
    expect(par(c(1, A), c(2, B, { processo: '1/2026' }))?.classificacao).toBe('conferencia');
    expect(par(c(1, A, { fim: d('2026-05-31') }), c(2, B, { inicio: d('2026-06-01') }))).toBeUndefined();
    expect(par(c(1, A), c(2, B, { fim: null }))?.classificacao).toBe('insuficiente');
  });
  it('dois imóveis alugados no mesmo bairro não viram sobreposição', () => {
    const im = (n: number) => `Locação do imóvel da Rua Teste nº ${n}, Bairro Alfa, para farmácia`;
    expect(par(c(1, im(10)), c(2, im(90)))?.classificacao).toBe('conferencia');
  });
  it('objetos diferentes não formam par', () => { expect(contratosSemelhantes(outros)).toEqual([]); });
});

describe('pagamentos possivelmente duplicados', () => {
  const pg = (o: { e?: Partial<PagamentoAnalise['empenho']>; id: number; dia: string; numero?: string }): PagamentoAnalise => ({ idOrigem: o.id, numero: o.numero ?? `${o.id}`, data: d(o.dia), valor: 500_00n, retido: 0n, empenho: { id: 1, numero: '10', credorDoc: '99', credorNome: 'EMPRESA TESTE', contaDespesa: '3.3.90.39', descricao: 'SERVICO TESTE', fonte: '1500', liquidacoes: [], totalPago: 1000_00n, totalLiquidado: 1000_00n, ...o.e } as PagamentoAnalise['empenho'] });
  it('parcelas com liquidação própria não são apontadas', () => {
    const e = { liquidacoes: [{ valor: 500_00n, data: d('2025-03-01') }, { valor: 500_00n, data: d('2025-03-05') }] };
    expect(pagamentosCoincidentes([pg({ id: 1, dia: '2025-03-02', e }), pg({ id: 2, dia: '2025-03-06', e })])).toEqual([]);
  });
  it('pago acima do liquidado com valores iguais é apontado', () => {
    const e = { liquidacoes: [{ valor: 500_00n, data: d('2025-03-01') }], totalLiquidado: 500_00n };
    expect(pagamentosCoincidentes([pg({ id: 1, dia: '2025-03-02', e }), pg({ id: 2, dia: '2025-03-06', e })])).toHaveLength(1);
  });
  it('datas distantes não são apontadas', () => {
    const e = { totalLiquidado: 500_00n };
    expect(pagamentosCoincidentes([pg({ id: 1, dia: '2025-03-02', e }), pg({ id: 2, dia: '2025-06-06', e })])).toEqual([]);
  });
});

describe('documentos e qualidade', () => {
  it('distingue não verificável, não localizado, incompleto e encontrado, e nunca diz "inexistente"', () => {
    const v = (x: Partial<Parameters<typeof verificarDocumentos>[0]>) => verificarDocumentos({ consultado: true, possuiDocumento: null, docs: [], termos: 0, direta: false, ...x })[0].situacao;
    expect(v({ consultado: false })).toBe('nao_verificavel');
    expect(v({})).toBe('nao_localizado');
    expect(v({ docs: [{ tipo: 'Contrato', titulo: 'x', situacao: 'sem_texto', confianca: '', campos: [] }] })).toBe('incompleto');
    expect(v({ docs: [{ tipo: 'Contrato', titulo: 'x', situacao: 'lido', confianca: 'alta', campos: [] }] })).toBe('encontrado');
  });
  it('falta de dado essencial e de vínculo rebaixa a qualidade', () => {
    const conc = conciliarContrato(contrato, [], new Map(), new Map(), ANOS, HOJE), ex = { documentosLidos: 0, pncpConfirmado: false, divergencias: 0, fonteAtrasada: false };
    expect(qualidadeContrato({ objeto: 'OBJETO DE TESTE COMPLETO', assinatura: null, inicio: null, fim: null, valorAtual: 0n, fornecedorDoc: '1', modalidade: '' }, conc, ex).nivel).toBe('DADOS INSUFICIENTES');
  });
  it('mascara CPF, e-mail e telefone, mas não o CNPJ', () => {
    expect(mascarar('CPF 123.456.789-09, CPF nº 12345678909, a.b@c.gov.br, (31) 99999-1234, CNPJ 22.934.889/0001-17')).toBe('CPF ***.***.***-**, CPF nº ***********, [e-mail], [telefone], CNPJ 22.934.889/0001-17');
  });
  it('só extrai o que está escrito, com a página', () => {
    const cs = extrairCampos(['Capa', 'CONTRATO Nº 12/2026. O valor total é de R$ 1.234,56. Lei nº 14.133/2021.'], 'alta');
    expect(cs.find((x) => x.campo === 'valor')).toMatchObject({ valor: 'R$ 1.234,56', pagina: 2 });
    expect(cs.find((x) => x.campo === 'garantia')).toBeUndefined();
    expect(textoLegivel('\u0001\u0002 12 3 %%% '.repeat(30))).toBe(false);
  });
});

describe('fontes públicas', () => {
  it('só acessa os hosts conhecidos, também depois de redirecionar', async () => {
    expect(() => conferirEndereco('https://exemplo.com/x')).toThrow(/fora das fontes/);
    expect(() => conferirEndereco('http://pncp.gov.br/x')).toThrow();
    const buscar = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://exemplo.com/' } }));
    await expect(lerPublico('https://pncp.gov.br/x', { buscar: buscar as any, pausaMs: 0 })).rejects.toThrow(/fora das fontes/);
    expect(buscar).toHaveBeenCalledTimes(1);
  });
  it('tenta de novo quando a fonte cai, com limite; erro definitivo não repete', async () => {
    const cai = vi.fn(async () => new Response('', { status: 503 }));
    await expect(lerPublico('https://pncp.gov.br/x', { buscar: cai as any, esperasMs: [1, 1], pausaMs: 0 })).rejects.toThrow(FonteIndisponivel);
    expect(cai).toHaveBeenCalledTimes(3);
    const nega = vi.fn(async () => new Response('', { status: 403 }));
    await expect(lerPublico('https://pncp.gov.br/x', { buscar: nega as any, esperasMs: [1, 1], pausaMs: 0 })).rejects.toThrow(/403/);
    expect(nega).toHaveBeenCalledTimes(1);
  });
  it('relaciona PNCP e portal só com CNPJ e mais uma prova', () => {
    const p = { id: 7, numero: '0012', ano: 2026, fornecedorDoc: '1', valorInicial: 10n, assinatura: d('2026-01-05') };
    const x = { numero: '12/2026', ano: 2026, fornecedorDoc: '1', valorInicial: 99n, assinatura: null };
    expect(relacionar(x, [p]).contratoId).toBe(7);
    expect(relacionar({ ...x, numero: '99/2026' }, [p]).contratoId).toBeNull(); // mesmo fornecedor não basta
    expect(relacionar({ ...x, numero: '99/2026', valorInicial: 10n, assinatura: d('2026-01-05') }, [p, { ...p, id: 8, numero: '13' }]).contratoId).toBeNull(); // dois possíveis
    expect(numeroContrato('CT 0045/2025', 2026)).toBe('45/2025');
  });
  it('CPF de pessoa física não é guardado', () => { expect(lerContratoPncp({ niFornecedor: '12345678909', valorInicial: 1 }).fornecedorDoc).toBe('***.456.789-**'); });
  it('lê a compra pelo número de controle', () => { expect(partesCompra('22934889000117-1-000123/2025')).toEqual({ orgaoCnpj: '22934889000117', sequencial: 123, ano: 2025 }); expect(partesCompra('x')).toBeNull(); });
  it('sanções: guarda só fornecedor do município e acusa arquivo com colunas trocadas', () => {
    const cab = '"CADASTRO";"CÓDIGO DA SANÇÃO";"TIPO DE PESSOA";"CPF OU CNPJ DO SANCIONADO";"NOME DO SANCIONADO";"CATEGORIA DA SANÇÃO";"DATA INÍCIO SANÇÃO";"DATA FINAL SANÇÃO";"ABRANGÊNCIA DA SANÇÃO"\n';
    const l = (n: string, doc: string) => `"CEIS";"${n}";"J";"${doc}";"EMPRESA; TESTE";"Suspensão";"01/02/2025";"";"No órgão sancionador"\n`;
    const r = lerSancoes(cab + l('1', '11111111000111') + l('2', '22222222000122'), 'CEIS', new Set(['11111111000111']));
    expect(r.total).toBe(2);
    expect(r.achadas).toMatchObject([{ codigo: '1', nome: 'EMPRESA; TESTE', fim: null }]);
    expect(() => lerSancoes('"A";"B"\n', 'CEIS', new Set())).toThrow(/coluna/);
  });
  it('o alcance da sanção depende do tipo e do órgão', () => {
    const s = { inicio: null, fim: null, uf: 'SP', esfera: 'ESTADUAL', orgao: 'SECRETARIA TESTE' };
    expect(alcancaMunicipio({ ...s, categoria: 'Declaração de Inidoneidade', abrangencia: '' })).toBe('sim');
    expect(alcancaMunicipio({ ...s, categoria: 'Impedimento de contratar', abrangencia: 'Na esfera e no poder do órgão sancionador' })).toBe('nao');
  });
  it('divergência entre fontes ignora o fim da vigência quando há aditivo de prazo', () => {
    const a = { valorInicial: 10n, assinatura: null, inicio: null, fim: d('2027-01-01') }, b = { ...a, fim: d('2026-01-01') };
    expect(divergenciasPncp(a, b)).toHaveLength(1);
    expect(divergenciasPncp(a, b, [{ mudaVigencia: true }])).toEqual([]);
  });
  it('preços: compara só item igual, na mesma unidade, de compras diferentes', () => {
    const i = (numeroCompra: string, valorUnitario: string, x = {}) => ({ numeroCompra, item: 1, descricao: 'PAPEL SULFITE A4 BRANCO 75 G', unidade: 'RESMA', quantidade: '10', valorUnitario, data: d('2026-01-01'), ...x });
    expect(compararPrecos([i('a', '20'), i('b', '40')], 50)).toMatchObject([{ pct: 100 }]);
    expect(compararPrecos([i('a', '20'), i('b', '40', { unidade: 'CAIXA' })], 50)).toEqual([]);
    expect(compararPrecos([i('a', '20'), i('b', '40', { descricao: 'PAPEL SULFITE A4 BRANCO 90 G' })], 50)).toEqual([]);
  });
});

it('planilha: valor vira número e texto que começa com = não vira fórmula', () => {
  const ws = XLSX.read(planilha([{ nome: 'A', titulos: ['x', 'y'], linhas: [[1234_56n, '=1+1']] }]), { type: 'buffer', cellFormula: true }).Sheets.A;
  expect(ws.A2.v).toBe(1234.56);
  expect(ws.B2).toMatchObject({ t: 's', v: '=1+1' });
  expect(ws.B2.f).toBeUndefined();
});

// casos que só apareceram ao rodar com os dados publicados de verdade (os valores aqui continuam sintéticos)
describe('ajustes vindos das fontes reais', () => {
  it('conta dividida entre secretarias, com mesmo valor e histórico, não é duplicidade', () => {
    const p = (id: number, orgao: string): PagamentoAnalise => ({ idOrigem: id, numero: `${id}`, data: d('2025-03-02'), valor: 500_00n, retido: 0n, empenho: { id, numero: `${id}`, credorDoc: '99', credorNome: 'EMPRESA TESTE', contaDespesa: '339039', descricao: 'SERVICO DE TELEFONIA MOVEL TESTE', fonte: '1500', orgao, unidade: 'U', projeto: 'P', liquidacoes: [], totalPago: 500_00n, totalLiquidado: 500_00n } });
    expect(pagamentosCoincidentes([p(1, 'SAUDE'), p(2, 'OBRAS')])).toEqual([]);
    expect(pagamentosCoincidentes([p(1, 'SAUDE'), p(2, 'SAUDE')])).toHaveLength(1);
  });
  it('portal sem reforço: liquidado acima do empenhado vira limitação e reduz o saldo do contrato', () => {
    const c = conciliarContrato(contrato, [emp({ valor: 100_00n, liquidacoes: [ev(400_00n)] })], new Map(), new Map(), ANOS, HOJE);
    expect(c.saldoContratual).toBe(850_00n);
    expect(c.saldoEmpenhos).toBe(0n);
    expect(c.limitacoes.join(' ')).toContain('não mostra reforços');
  });
  it('endereço de entrega colado no objeto não torna dois contratos parecidos', () => {
    const fim = ' Entrega Produto:\tLOCAL FÍSICO: ADMINISTRAÇÃO CENTRAL LOGRADOURO: PRAÇA TESTE BAIRRO: CENTRO';
    expect(palavras(`Seguro de vida${fim}`)).toEqual(palavras('Seguro de vida'));
    expect(unidadesCitadas(`Seguro de vida${fim}`)).toEqual([]);
  });
  it('sanção de outro município com alcance amplo fica para conferência', () => {
    const s = { inicio: null, fim: null, uf: 'SP', esfera: 'MUNICIPAL', orgao: 'PREFEITURA TESTE' };
    expect(alcancaMunicipio({ ...s, categoria: 'Suspensão', abrangencia: 'Em todos os Poderes da Esfera do órgão sancionador' })).toBe('conferir');
    expect(alcancaMunicipio({ ...s, categoria: 'Suspensão', abrangencia: 'Todas as Esferas em todos os Poderes' })).toBe('sim');
  });
  it('lê a coluna de abrangência com a grafia que a CGU usa', () => {
    const csv = '"CÓDIGO DA SANÇÃO";"CPF OU CNPJ DO SANCIONADO";"NOME DO SANCIONADO";"CATEGORIA DA SANÇÃO";"DATA INÍCIO SANÇÃO";"ABRAGÊNCIA DA SANÇÃO"\n"1";"44444444000144";"EMPRESA TESTE";"Suspensão";"01/01/2026";"Todas as Esferas"\n';
    expect(lerSancoes(csv, 'CEIS', new Set(['44444444000144'])).achadas[0].abrangencia).toBe('Todas as Esferas');
  });
  it('CPF sai mascarado; CNPJ, que é público, sai inteiro', () => {
    expect(docVisivel('12345678901')).toBe('***.456.789-**');
    expect(docVisivel('44444444000144')).toBe('44444444000144');
  });
  it('aditivo publicado só como arquivo é encontrado', () => {
    const v = verificarDocumentos({ consultado: true, possuiDocumento: false, termos: 0, direta: false, docs: [{ tipo: 'Termo Aditivo', titulo: '1º ADITIVO.pdf', situacao: 'listado', confianca: '', campos: [] }] });
    expect(v.find((x) => x.item === 'Termos aditivos')!.situacao).toBe('encontrado');
  });
});
