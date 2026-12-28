// Contratos de 2020 em diante: página do contrato, vínculo pela despesa, valor atualizado, cadastro do CNPJ e limites antigos.
// TODOS OS DADOS DESTE ARQUIVO SÃO SINTÉTICOS (teste).
import { describe, expect, it } from 'vitest';
import { lerDetalheContratoHtml } from '@/lib/financas/conectores/abaco/leitores';
import { lerEmpresa } from '@/lib/financas/conectores/receita';
import { pelaDespesaDoContrato } from '@/lib/financas/coleta/ligacoes';
import { valorAtualizado } from '@/lib/financas/contratos/dados';
import { limiteDispensa } from '@/lib/financas/contratos/legal';
import { vezesDoPrazo } from '@/lib/financas/contratos/regras';
import { adiantamento, citaAtaExterna, citaInstrumento, dispensaEmergencial, ehEmergencial, falaDePublicidade, pagoSemCobertura } from '@/lib/financas/contratos/regrasFavorecimento';
import { categoria, ehPublicaOuConcessionaria } from '@/lib/financas/contratos/texto';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const pagina = (g: object) => `<html><form><input type="hidden" name="GXState" value='${JSON.stringify(g).replace(/'/g, '&#39;')}'></form></html>`;
const ITEM = { ContratoItemContratoId: 7, ContratoItemId: 1, ContratoItemDsc: 'SERVICO TESTE', ContratoItemQtdAnt: '10,00', ContratoItemQtd: '15,00', ContratoItemValorAnt: '100,00', ContratoItemValor: '100,00', ContratoItemValorTotalAnt: '1.000,00', ContratoItemValorTotal: '1.500,00' };
const DOT = { ContratoDotContratoId: 7, ContratoDotId: 3, ContratoDotData: '05/02/2025', ContratoDotVlr: '500,00', ContratoDotDsc: 'DESPESA TESTE' };

describe('página do contrato no portal', () => {
  it('lê itens com o antes e o depois, despesas e anexos', () => {
    const r = lerDetalheContratoHtml(pagina({ vLISTASDTCONTRATOITEM: [ITEM], vLISTASDTCONTRATODOTACAO: [DOT], vSDTANEXO: [{ AnexoId: 9, AnexoData: '01/02/2025', AnexoDescricao: 'TERMO 1', AnexoTipo: 'TERMOADITIVO' }] }), 7)!;
    expect(r.itens[0]).toMatchObject({ qtdAnterior: '10,00', qtdAtual: '15,00', totalAnterior: 1000_00n, totalAtual: 1500_00n });
    expect(r.dotacoes[0]).toMatchObject({ valor: 500_00n, data: new Date('2025-02-05T12:00:00Z'), descricao: 'DESPESA TESTE' });
    expect(r.anexos[0]).toMatchObject({ idOrigem: 9, titulo: 'TERMO 1' });
  });
  it('página de outro contrato, sem dados ou em outro formato é recusada, não vira "sem itens"', () => {
    expect(() => lerDetalheContratoHtml(pagina({ vLISTASDTCONTRATOITEM: [{ ...ITEM, ContratoItemContratoId: 8 }] }), 7)).toThrow(/contrato 8/);
    expect(() => lerDetalheContratoHtml('<html></html>', 7)).toThrow(/sem os dados/);
    expect(() => lerDetalheContratoHtml(pagina({ outra: 1 }), 7)).toThrow(/mudou de formato/);
  });
});

describe('vínculo pela despesa listada no contrato', () => {
  const e = { data: d('2025-02-05'), valor: 500_00n, descricao: 'PAGAMENTO DE SERVICO TESTE CONFORME PROCESSO INTERNO DA SECRETARIA' };
  const x = (contratoId: number, dia = '2025-02-05', valor = 500_00n) => ({ contratoId, data: d(dia), valor });
  it('mesma data, valor e texto num só contrato: certeza alta', () => {
    expect(pelaDespesaDoContrato(e, [x(1), x(2, '2025-03-01')])).toEqual({ contratoId: 1, certeza: 'alta' });
  });
  it('a mesma despesa em dois contratos não prova nada', () => {
    expect(pelaDespesaDoContrato(e, [x(1), x(2)])).toBeNull();
  });
  it('só o texto longo coincide: certeza média; texto curto não basta', () => {
    expect(pelaDespesaDoContrato(e, [x(1, '2025-03-01', 1n)])).toEqual({ contratoId: 1, certeza: 'media' });
    expect(pelaDespesaDoContrato({ ...e, descricao: 'SERVICO' }, [x(1, '2025-03-01', 1n)])).toBeNull();
    expect(pelaDespesaDoContrato(e, [])).toBeNull();
  });
});

describe('contas e limites', () => {
  it('valor atualizado vem dos itens só quando a base deles bate com o valor inicial', () => {
    const c = { valorInicial: 1000_00n, valorAtual: 1000_00n, valorItens: 1500_00n, valorItensInicial: 1000_00n };
    expect(valorAtualizado(c)).toEqual({ valor: 1500_00n, pelosItens: true });
    expect(valorAtualizado({ ...c, valorItensInicial: 300_00n })).toEqual({ valor: 1000_00n, pelosItens: false });
    expect(valorAtualizado({ ...c, valorItens: null, valorItensInicial: null })).toEqual({ valor: 1000_00n, pelosItens: false });
  });
  it('limite de dispensa muda com a data: 2018, calamidade de 2020 e 2021', () => {
    expect(limiteDispensa(d('2020-02-01'))!.demais).toBe(1_760_000n);
    expect(limiteDispensa(d('2020-06-01'))!.demais).toBe(5_000_000n);
    expect(limiteDispensa(d('2021-02-01'))!.demais).toBe(1_760_000n);
    expect(limiteDispensa(d('2017-01-01'))).toBeNull();
  });
  it('renovação de prazo conta quantas vezes o período original se repetiu', () => {
    const pncp = { inicio: d('2024-01-01'), fim: d('2024-12-31') };
    expect(vezesDoPrazo({ inicio: d('2024-01-01'), fim: d('2024-12-31'), pncp })).toBe(1);
    expect(vezesDoPrazo({ inicio: d('2024-01-01'), fim: d('2025-12-31'), pncp })).toBeCloseTo(2, 1);
    expect(vezesDoPrazo({ inicio: null, fim: null, pncp: null })).toBe(1);
  });
  it('pagamento à frente do prazo: compara o acumulado com o tempo decorrido', () => {
    const c = { inicio: d('2025-01-01'), fim: d('2026-01-01'), valorAtual: 1000_00n };
    expect(adiantamento(c, [{ data: d('2025-02-01'), valor: 800_00n }])).toMatchObject({ pagoBp: 8000 });
    expect(adiantamento(c, [{ data: d('2025-02-01'), valor: 800_00n }])!.dif).toBeGreaterThan(7000);
    expect(adiantamento({ ...c, inicio: null }, [])).toBeNull();
  });
});

describe('áreas de maior risco', () => {
  it('licença de programa para projetos de engenharia não vira obra', () => {
    expect(categoria('AQUISIÇÃO DE LICENÇAS PARA USO DO SOFTWARE CAD, PARA ELABORAR PROJETOS DE ENGENHARIA')).toBe('Tecnologia');
    expect(categoria('EXECUÇÃO DE OBRA DE CONTENÇÃO')).toBe('Obras e engenharia');
  });
  it('reconhece publicidade, sem confundir com publicação legal', () => {
    expect(falaDePublicidade('SERVIÇOS DE PUBLICIDADE E PROPAGANDA')).toBe(true);
    expect(falaDePublicidade('PUBLICIDADE LEGAL NO DIARIO OFICIAL')).toBe(false);
    expect(categoria('PRESTAÇÃO DE SERVIÇOS DE PUBLICIDADE POR AGENCIA')).toBe('Publicidade e comunicação');
  });
  it('reconhece adesão a ata de outro órgão', () => {
    expect(citaAtaExterna('ADESÃO À ATA DE REGISTRO DE PREÇOS 10/2024')).toBe(true);
    expect(citaAtaExterna('ATA DE REGISTRO DE PREÇOS 10/2024 DO MUNICIPIO')).toBe(false);
  });
  it('consórcio público e concessionária ficam fora; consórcio de empresas não', () => {
    expect(ehPublicaOuConcessionaria('INSTITUICAO DE COOPERACAO INTERMUNICIPAL TESTE')).toBe(true);
    expect(ehPublicaOuConcessionaria('CONSORCIO TESTE ENGENHARIA')).toBe(false);
  });
});

describe('cadastro do CNPJ', () => {
  it('lê abertura, capital e sócios; recusa resposta de outra empresa', () => {
    const j = { cnpj: '11111111000111', razao_social: 'EMPRESA TESTE', data_inicio_atividade: '2024-05-10', capital_social: 1000, qsa: [{ nome_socio: 'PESSOA TESTE', cnpj_cpf_do_socio: '***111222**' }] };
    expect(lerEmpresa(j, '11111111000111')).toMatchObject({ abertura: new Date('2024-05-10T12:00:00Z'), capital: 1000_00n });
    expect(JSON.parse(lerEmpresa(j, '11111111000111').socios)[0]).toMatchObject({ nome: 'PESSOA TESTE', documento: '***111222**' });
    expect(() => lerEmpresa(j, '22222222000122')).toThrow(/outra empresa/);
  });
});

describe('serviço pago sem cobertura contratual', () => {
  it.each([
    ['HORAS EXCEDENTES DO CONTRATO 1/2020 NÃO ADITADAS. INDENIZAÇÃO À EMPRESA TESTE', true],
    ['INDEMNIZAÇÃO DE LOCAÇÃO DO IMÓVEL', true],
    ['AVALIAÇÕES DE SETEMBRO (EMPENHO A POSTERIORI AUTORIZADO)', true],
    ['INDENIZAÇÃO JUDICIAL DECORRENTE DE DESAPROPRIAÇÃO', false],
    ['SUBSÍDIO TARIFÁRIO INDENIZATÓRIO CONFORME LEI', false],
    ['SERVIÇO DE LIMPEZA DE JANEIRO', false],
  ])('%s', (t, esperado) => expect(pagoSemCobertura(t)).toBe(esperado));
});

describe('instrumento da parceria citado no empenho', () => {
  it.each([
    ['CONTRIBUIÇÃO REFERENTE AO TC Nº 26/2023 - BLOCO 04', true],
    ['SUBVENÇÃO SOCIAL - TC. 007/2021 - 01 PARCELA', true],
    ['REPASSE TF N° 3/2024', true],
    ['SUBVENÇÃO SOCIAL REFERENTE A MARÇO', false],
  ])('%s', (t, esperado) => expect(citaInstrumento(t)).toBe(esperado));
});

describe('dispensa emergencial', () => {
  it('reconhece pelo amparo legal do PNCP e pelo objeto', () => {
    expect(dispensaEmergencial('Lei 14.133/2021, Art. 75, VIII')).toBe(true);
    expect(dispensaEmergencial('Lei 14.133/2021, Art. 75, II')).toBe(false);
    expect(ehEmergencial('CONTRATAÇÃO EMERGENCIAL DE EMPRESA')).toBe(true);
    expect(ehEmergencial('SERVIÇOS DE URGÊNCIA E EMERGÊNCIA')).toBe(false);
  });
});
