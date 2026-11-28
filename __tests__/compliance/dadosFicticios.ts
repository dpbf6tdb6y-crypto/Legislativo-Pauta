// Cenário FICTÍCIO para testar a tela Hoje. Nenhum valor é de um município real.
const c = (reais: number) => BigInt(Math.round(reais * 100));

export const HOJE = new Date(2026, 10, 28, 10, 0, 0);

export function cenario() {
  const baixadoEm = new Date(2026, 10, 28, 2, 30);
  const ind = (relatorio: string, periodo: number, valores: Record<string, string>) => Object.entries(valores).map(([chave, valor]) => ({ relatorio, ano: 2026, periodo, chave, valor }));
  const orgao = (orgaoCod: string, orgaoNome: string, dot: number, emp: number, pago: number) => ({
    ano: 2026, mes: 0, orgaoCod, orgaoNome, dotInicial: c(dot * 0.9), dotAtual: c(dot), empenhado: c(emp), liquidado: c(emp * 0.9), pago: c(pago),
  });
  const conta = (contaCod: string, contaPai: string, nome: string, prev: number, arrec: number) => ({
    ano: 2026, mes: 10, contaCod, contaPai, nome, previstoInicial: c(prev), previstoAtual: c(prev * 1.02), arrecAteMes: c(arrec), arrecMes: c(arrec / 10),
  });
  const contrato = (id: number, dias: number, situacao = 'Contrato Vigente') => ({
    id, numero: String(id), ano: 2026, situacao, fim: new Date(Date.UTC(2026, 10, 28 + dias)), valorAtual: c(100_000 * id), objeto: 'Objeto fictício', fornecedorNome: `Fornecedor ${id}`, idOrigem: id,
  });
  return {
    despesaOrgaoMes: [
      orgao('02', 'SECRETARIA DE EXEMPLO DE OBRAS', 200_000_000, 100_000_000, 90_000_000),
      orgao('03', 'SECRETARIA DE EXEMPLO DE SAÚDE', 300_000_000, 280_000_000, 250_000_000),
      orgao('04', 'SECRETARIA DE EXEMPLO DE EDUCAÇÃO', 100_000_000, 70_000_000, 60_000_000),
      orgao('01', 'CÂMARA MUNICIPAL', 40_000_000, 37_000_000, 34_000_000),
    ],
    receitaContaMes: [
      conta('100000', '', 'RECEITAS CORRENTES', 500_000_000, 420_000_000),
      conta('110000', '100000', 'IMPOSTOS', 500_000_000, 420_000_000),
      // receita-base do teto da Câmara (art. 29-A), do ano anterior
      { ...conta('1114511100', '', 'BASE DO ANO ANTERIOR', 1, 600_000_000), ano: 2025, mes: 12 },
    ],
    indicadorFiscal: [
      ...ind('RREO', 5, {
        rec_realizada: '420000000', primario_meta: '-10000000', primario_apurado: '-25000000', saldo_exercicios_anteriores: '20000000',
        mde_pct: '23.4', mde_minimo_pct: '25', mde_valor: '90000000', asps_pct: '22', asps_minimo_pct: '15', asps_valor: '80000000',
        fundeb_pct: '71.5', fundeb_minimo_pct: '70', fundeb_valor: '40000000', populacao: '100000',
      }),
      ...ind('RGF', 2, { rcl: '600000000', dtp: '250000000', dtp_pct: '41.66', limite_alerta_pct: '48.6', limite_prudencial_pct: '51.3', limite_max_pct: '54', dcl_pct: '-12.5', dcl_limite_pct: '120', dcl: '-75000000' }),
    ],
    arquivoBruto: ['despesa_orgao', 'receitas', 'contratos', 'restos_a_pagar', 'despesa_natureza', 'despesa_funcao', 'rgf', 'rreo'].map((tipo) => ({ tipo, baixadoEm, coletaId: 1 })),
    empenho: [{ id: 1, orgao: 'SECRETARIA DE EXEMPLO DE OBRAS', ano: 2026, atualizadoEm: baixadoEm, tipo: 'GLOBAL' }],
    coleta: [{ id: 1, status: 'ok', inicio: baixadoEm, fim: baixadoEm, portalAtualizadoEm: '' }],
    contrato: [contrato(1, 0), contrato(2, 12), contrato(3, 30), contrato(4, 31), contrato(5, 90, 'Contrato Vigente - Aditivado'), contrato(6, 91), contrato(7, 5, 'Contrato Encerrado'), contrato(8, -1)],
    folhaMes: [{ anoMes: '2026/10', linhasPortal: 10, linhasColetadas: 10 }],
    regra: [] as any[],
    apontamento: [] as any[],
    pontoAuditoria: [] as any[],
    eventoAuditoria: [] as any[],
    responsavelSecretaria: [] as any[],
    parametroCompliance: [] as any[],
    prazoTribunal: [] as any[],
    comprovacaoCaixa: [] as any[],
  };
}
