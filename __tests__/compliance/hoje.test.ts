// Tela "Hoje": faixas, agenda, dinheiro parado, camada de dados e botões (banco em memória, dados fictícios).
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { estadoCamara, estadoDivida, estadoMinimo, estadoPessoal, montarParametros, PARAMETROS_PADRAO as P } from '@/lib/compliance/faixas';
import { fraseResumo, iniciais, linguagemSimples, montarAgenda, saudacao, dinheiroParado } from '@/lib/compliance/calculos';
import { getCobrancas, getConfiancaDados, getDinheiroParado, getPrazos30Dias, getResumo, getRiscos, getTermometro } from '@/lib/compliance/hoje';
import { comprovarCaixa, desfazerCobranca, levarAoControlador, pedirExplicacao, salvarParametros } from '@/lib/compliance/operacoes';
import { assinaturaCaixa } from '@/lib/compliance/faixas';
import { pagoContraReceita } from '@/lib/financas/painel/fiscal';
import { carregarExecucao, carregarReceita } from '@/lib/financas/painel/carregar';
import { resumoContratos, vigentesVencendo } from '@/lib/financas/painel/contratos';
import { carregarPainel } from '@/lib/financas/painel/compliance';
import { PERFIS, pode } from '@/lib/financas/perfis';
import { bancoMemoria } from './bancoMemoria';
import { cenario, HOJE } from './dadosFicticios';

const novo = (mudar: (d: ReturnType<typeof cenario>) => void = () => {}) => {
  const d = cenario();
  mudar(d);
  return bancoMemoria(d);
};
const prefeito = { nome: 'Pessoa Teste', perfil: 'prefeito', cargo: 'Prefeito' };

describe('faixas do semáforo', () => {
  it('mínimos: folgado com 3 pontos ou mais, apertado entre 0 e 3, abaixo do mínimo', () => {
    expect(estadoMinimo(2800n, 2500n, P).sinal).toBe('folgado');
    expect(estadoMinimo(2799n, 2500n, P).texto).toBe('Apertado');
    expect(estadoMinimo(2500n, 2500n, P).texto).toBe('Apertado');
    expect(estadoMinimo(2499n, 2500n, P).texto).toBe('Abaixo do mínimo');
  });
  it('folha, Câmara e dívida', () => {
    expect([estadoPessoal('abaixo'), estadoPessoal('alerta'), estadoPessoal('prudencial'), estadoPessoal('maximo')].map((e) => e.sinal)).toEqual(['folgado', 'atencao', 'grave', 'grave']);
    expect(estadoCamara(84.9, 99, P).sinal).toBe('folgado');
    expect(estadoCamara(85, 100, P).sinal).toBe('atencao');
    expect(estadoCamara(70, 100.1, P).sinal).toBe('grave');
    expect(estadoDivida(10799n, 12000n, P).sinal).toBe('folgado');
    expect(estadoDivida(10800n, 12000n, P).sinal).toBe('atencao');
    expect(estadoDivida(12001n, 12000n, P).sinal).toBe('grave');
  });
  it('parâmetros: o gravado vale; vazio ou fora da faixa volta ao padrão', () => {
    const p = montarParametros([{ chave: 'camaraAtencaoPct', valor: '80' }, { chave: 'paradoPontos', valor: '' }, { chave: 'cobrancaPrazoDias', valor: '999' }]);
    expect([p.camaraAtencaoPct, p.paradoPontos, p.cobrancaPrazoDias]).toEqual([80, 10, 7]);
  });
});

describe('textos', () => {
  it('saudação pela hora de Brasília', () => {
    expect(saudacao(new Date('2026-11-28T12:00:00Z'))).toBe('Bom dia');
    expect(saudacao(new Date('2026-11-28T17:00:00Z'))).toBe('Boa tarde');
    expect(saudacao(new Date('2026-11-28T23:00:00Z'))).toBe('Boa noite');
    expect(iniciais('Maria de Souza Lima')).toBe('ML');
  });
  it('frase do alto', () => {
    expect(fraseResumo({ graves: ['x', 'y', 'z'], atencao: 0, folgados: ['Saúde', 'a dívida'], apertados: ['Educação'], temDados: true }))
      .toBe('Se o Tribunal de Contas olhasse hoje, os dois primeiros pontos seriam x e y. Saúde e a dívida estão folgados. Educação está perto do limite.');
    expect(fraseResumo({ graves: [], atencao: 2, folgados: [], apertados: [], temDados: true })).toContain('não haveria ponto grave nos números que o sistema confere. Há 2 pontos em atenção.');
    expect(fraseResumo({ graves: [], atencao: 0, folgados: [], apertados: [], temDados: false })).toContain('não há dados');
  });
  it('linguagem simples nos textos das regras', () => {
    expect(linguagemSimples('Restos a pagar não processados × RCL, LDO e resultado primário')).toBe('contas de anos anteriores ainda não entregues × receita líquida, lei de diretrizes e meta fiscal');
  });
});

describe('definições únicas', () => {
  it('"vence de hoje a 90 dias" é o mesmo número no Painel, na tela Contratos e na definição', async () => {
    const { db, tabelas } = novo();
    const painel = await carregarPainel(db, 2026, undefined, HOJE);
    const contratos = resumoContratos(tabelas.contrato as any, HOJE).vencimentos;
    expect(vigentesVencendo(tabelas.contrato as any, HOJE, 90).map((x: any) => x.id)).toEqual([1, 2, 3, 4, 5]);
    expect(painel.contratos.em90).toBe(5);
    expect(contratos).toHaveLength(5);
    expect(painel.contratos.em30).toBe(3);
  });
  it('pagou mais do que arrecadou: Município, sem restos a pagar', async () => {
    const { db } = novo();
    const pr = pagoContraReceita(await carregarExecucao(db, HOJE), await carregarReceita(db, HOJE))!;
    expect([pr.receita, pr.pago, pr.diferenca]).toEqual([42_000_000_000n, 43_400_000_000n, 1_400_000_000n]);
  });
});

describe('agenda dos próximos 30 dias', () => {
  const agenda = (prazosTribunal: any[] = []) => montarAgenda({ hoje: HOJE, rreoColetado: { ano: 2026, bimestre: 5 }, rgfColetado: null, camara: '', contratos: [], prazosTribunal, formatarValor: String });
  it('ordenada por data, com a Câmara no dia 20, o fim do ano e os convênios', () => {
    const a = agenda([{ data: new Date(2026, 11, 5), titulo: 'Envio fictício', detalhe: '', baseLegal: '' }, { data: new Date(2027, 1, 1), titulo: 'Fora da janela', detalhe: '', baseLegal: '' }]);
    expect(a.map((i) => i.titulo)).toEqual(['Publicar o relatório resumido do orçamento (RREO)', 'Envio fictício', 'Repasse mensal à Câmara', 'Fechamento do exercício de 2026', 'Convênios: fim da vigência e prestação de contas']);
    expect(a[0].data).toEqual(new Date(2026, 10, 30)); // 30 dias após o 5º bimestre
    expect(a[2].data).toEqual(new Date(2026, 11, 20));
    expect(a.at(-1)!.data).toBeNull();
  });
});

describe('dinheiro parado', () => {
  it('exige atraso e saldo mínimos, e ordena pelo saldo', () => {
    const l = (orgaoCod: string, dot: bigint, emp: bigint) => ({ orgaoCod, orgaoNome: orgaoCod, dotAtual: dot, empenhado: emp });
    const r = dinheiroParado([l('pouco-saldo', 100_000_00n, 0n), l('em-dia', 1_000_000_000n, 850_000_000n), l('menor', 1_000_000_000n, 500_000_000n), l('maior', 9_000_000_000n, 1_000_000_000n)], 9000n, P);
    expect(r.map((x) => x.orgaoCod)).toEqual(['maior', 'menor']);
  });
});

describe('camada de dados da tela Hoje', () => {
  it('termômetro: vermelhos, depois amarelos, depois verdes', async () => {
    const t = await getTermometro(novo().db, HOJE);
    expect(t.map((c) => `${c.assunto}:${c.sinal}`)).toEqual([
      'meta_fiscal:grave', 'creditos:grave', 'educacao:grave', 'fundeb:atencao', 'saude:folgado', 'pessoal:folgado', 'camara:atencao', 'divida:folgado',
    ].sort((a, b) => ['grave', 'atencao', 'folgado'].indexOf(a.split(':')[1]) - ['grave', 'atencao', 'folgado'].indexOf(b.split(':')[1])));
    // sem a base de cálculo do RREO, a folga do mínimo vem só em pontos
    expect(t.find((c) => c.assunto === 'saude')!.folga).not.toContain('R$');
    expect(t.find((c) => c.assunto === 'camara')!.selo).toContain('estimativa');
  });
  it('folga em reais quando a base de cálculo existe', async () => {
    const { db } = novo((d) => d.indicadorFiscal.push({ relatorio: 'RREO', ano: 2026, periodo: 5, chave: 'asps_base', valor: '400000000' }));
    expect((await getTermometro(db, HOJE)).find((c) => c.assunto === 'saude')!.folga).toContain('R$ 20,0 mi a mais que o mínimo');
  });
  it('resumo, prazos, dinheiro parado e confiança', async () => {
    const { db } = novo();
    expect((await getResumo(db, HOJE)).frase).toContain('os dois primeiros pontos seriam');
    const prazos = await getPrazos30Dias(db, HOJE);
    expect(prazos.itens.some((i) => i.titulo === '3 contratos vencem de hoje a 30 dias')).toBe(true);
    const parado = await getDinheiroParado(db, HOJE);
    expect(parado.secretarias.map((s) => s.orgaoCod)).toEqual(['02', '04']);
    expect((await getConfiancaDados(db, HOJE)).confiavel).toBe(true);
    const velho = novo((d) => d.arquivoBruto.forEach((a) => (a.baixadoEm = new Date(2026, 10, 20))));
    const conf = await getConfiancaDados(velho.db, HOJE);
    expect(conf.confiavel).toBe(false);
    expect(conf.explicacao).toContain('sem atualização desde 20/11/2026');
    expect(conf.explicacao).not.toMatch(/coleta|log|timeout/i);
  });
  it('riscos: graves primeiro; só entram apontamentos de regra aprovada e sem repetir assunto', async () => {
    const ap = (id: number, regraCodigo: string) => ({ id, regraCodigo, status: 'para_analise', chaveUnica: `${regraCodigo}:${id}`, entidade: 'indicador', entidadeId: 'x', resumo: `caso ${id}`, valorEncontrado: '', criadoEm: HOJE });
    const { db } = novo((d) => {
      d.regra.push({ codigo: 'C2a', estado: 'aprovada' }, { codigo: 'E3', estado: 'aprovada' }, { codigo: 'C4', estado: 'desligada' }, { codigo: 'C2b', estado: 'aprovada' });
      d.apontamento.push(ap(1, 'C2a'), ap(2, 'E3'), ap(3, 'C4'), ...[4, 5, 6, 7].map((i) => ap(i, 'C2b')));
    });
    const r = await getRiscos(db, HOJE);
    expect(r.riscos.map((x) => x.sinal)).toEqual([...r.riscos.map((x) => x.sinal)].sort((a, b) => Number(a !== 'grave') - Number(b !== 'grave')));
    const chaves = r.riscos.map((x) => x.chave);
    expect(chaves).toContain('hoje:caixa:2026');
    expect(chaves).toContain('apontamento:1');
    expect(chaves).not.toContain('apontamento:2'); // mesmo assunto do cartão do caixa
    expect(chaves).not.toContain('apontamento:3'); // regra desligada
    expect(r.riscos.find((x) => x.chave === 'hoje:regra:C2b:2026')!.titulo).toContain('4 casos');
    expect(r.regrasPendentes).toBeGreaterThan(0);
  });
});

describe('botões da tela Hoje', () => {
  const chave = 'hoje:educacao:2026';
  const risco = async (db: any) => (await getRiscos(db, HOJE)).riscos.find((x) => x.chave === chave)!;

  it('pedir explicação cria a cobrança com prazo de 7 dias; desfazer permite pedir de novo', async () => {
    const { db, tabelas } = novo();
    await expect(pedirExplicacao(db, prefeito, HOJE, chave, '')).rejects.toThrow('Escolha a secretaria');
    const p = await pedirExplicacao(db, prefeito, HOJE, chave, '04');
    await pedirExplicacao(db, prefeito, HOJE, chave, '04'); // clique repetido não duplica
    expect(tabelas.pontoAuditoria).toHaveLength(1);
    expect(tabelas.pontoAuditoria[0]).toMatchObject({ criadoPorPerfil: 'prefeito', orgaoCod: '04', origemRef: chave, baseLegal: 'CF, art. 212' });
    expect(tabelas.pontoAuditoria[0].prazo).toEqual(new Date(2026, 11, 5, 12));
    expect((await risco(db)).cobranca).toMatchObject({ pontoId: p.id, podeDesfazer: true });
    const lista = await getCobrancas(db, HOJE);
    expect(lista.itens[0]).toMatchObject({ situacao: 'no prazo', prazo: '05/12/2026' });
    expect(lista.secretariasSemResponsavel).toBe(3);

    await desfazerCobranca(db, prefeito, p.id);
    expect((await risco(db)).cobranca).toBeNull();
    await pedirExplicacao(db, prefeito, HOJE, chave, '04');
    expect(tabelas.pontoAuditoria).toHaveLength(2);
  });

  it('risco que continua depois da cobrança resolvida pode ser cobrado de novo', async () => {
    const { db, tabelas } = novo();
    await pedirExplicacao(db, prefeito, HOJE, chave, '04');
    tabelas.pontoAuditoria[0].status = 'resolvido';
    expect((await risco(db)).cobranca).toBeNull();
    await pedirExplicacao(db, prefeito, HOJE, chave, '04');
    expect(tabelas.pontoAuditoria.map((p) => p.status)).toEqual(['resolvido', 'aberto']);
  });

  it('não desfaz cobrança que não saiu da tela Hoje nem a já respondida', async () => {
    const { db, tabelas } = novo((d) => d.pontoAuditoria.push({ id: 5, origemRef: '', status: 'aberto' }));
    await expect(desfazerCobranca(db, prefeito, 5)).rejects.toThrow('não saiu da tela Hoje');
    const p = await pedirExplicacao(db, prefeito, HOJE, chave, '04');
    tabelas.eventoAuditoria.push({ pontoId: p.id, tipo: 'resposta' });
    await expect(desfazerCobranca(db, prefeito, p.id)).rejects.toThrow('já respondeu');
  });

  it('usa a secretaria definida para o assunto', async () => {
    const { db, tabelas } = novo((d) => d.parametroCompliance.push({ chave: 'secretaria_educacao', valor: '04' }));
    await pedirExplicacao(db, prefeito, HOJE, chave, '02');
    expect(tabelas.pontoAuditoria[0].orgaoCod).toBe('04');
  });

  it('levar ao controlador cria um só apontamento, que não volta como risco', async () => {
    const { db, tabelas } = novo();
    await levarAoControlador(db, 'p', prefeito, HOJE, chave);
    await levarAoControlador(db, 'p', prefeito, HOJE, chave);
    expect(tabelas.apontamento).toHaveLength(1);
    expect(tabelas.apontamento[0]).toMatchObject({ regraCodigo: 'ENC', status: 'para_analise' });
    expect(tabelas.apontamento[0].resumo).toContain('Encaminhado por Pessoa Teste (Prefeito)');
    expect((await risco(db)).levado).not.toBeNull();
    expect((await getRiscos(db, HOJE)).temApontamentosDeRegra).toBe(false);
  });

  it('caixa comprovado tira o risco só enquanto os números forem os mesmos', async () => {
    const { db, tabelas } = novo();
    const pr = pagoContraReceita(await carregarExecucao(db, HOJE), await carregarReceita(db, HOJE))!;
    await expect(comprovarCaixa(db, 'p', 'C', HOJE, 'curta', assinaturaCaixa(pr))).rejects.toThrow('pelo menos 20');
    await comprovarCaixa(db, 'p', 'C', HOJE, 'Demonstrativo fictício de caixa por fonte, anexo X', assinaturaCaixa(pr));
    const tem = async () => (await getRiscos(db, HOJE)).riscos.some((x) => x.assunto === 'caixa');
    expect(await tem()).toBe(false);
    tabelas.despesaOrgaoMes[0].pago += 100n;
    expect(await tem()).toBe(true);
  });

  it('parâmetro inválido não grava nada', async () => {
    const { db, tabelas } = novo();
    await expect(salvarParametros(db, 'p', 'C', (k) => (k === 'cobrancaPrazoDias' ? '0' : ''))).rejects.toThrow('Valor inválido');
    expect(tabelas.parametroCompliance).toHaveLength(0);
  });
});

describe('perfis do gabinete', () => {
  it('o Vice consulta e cobra, mas não assina nem vê nomes na folha', () => {
    expect(['orcamento', 'cobrar', 'documentos'].every((x) => pode('vice_prefeito', x as any))).toBe(true);
    expect(['documentos_decidir', 'documentos_parecer', 'folha_nomes', 'regras_aprovar', 'chaves'].some((x) => pode('vice_prefeito', x as any))).toBe(false);
  });

  it('o Assessor de Governança tem o mesmo acesso do Prefeito', () => {
    expect(PERFIS.assessor_governanca.pode).toEqual(PERFIS.prefeito.pode);
  });
});
