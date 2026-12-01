// Fase 4: origem e fases ligadas aos botões da tela Hoje e à Auditoria por secretaria.
// Banco em memória, dados fictícios.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import {
  concluirComoSecretaria, desfazerDecisao, devolverConclusao, informarConclusao, problemasDosApontamentos, problemasDosPontos, reabrirProblema, registrarDecisao, sincronizarRiscos, validarConclusao,
} from '@/lib/compliance/ciclo';
import { getResumo, getRiscos } from '@/lib/compliance/hoje';
import { aoClassificarApontamento } from '@/lib/compliance/ligacao';
import { desfazerCobranca, levarAoControlador, pedirExplicacao } from '@/lib/compliance/operacoes';
import { lerProblema, lerProblemas } from '@/lib/compliance/problemas';
import { criarPonto, mudarStatus, registrarEvento, responderComoSecretaria } from '@/lib/financas/auditoria/acoes';
import { pode, PERFIS } from '@/lib/financas/perfis';
import { fraseSituacao } from '@/lib/problemas/modelo';
import { bancoMemoria } from './bancoMemoria';
import { cenario, HOJE } from './dadosFicticios';

const prefeito = { nome: 'Pessoa Teste', perfil: 'prefeito', cargo: 'Prefeito' };
const dia = (n: number) => new Date(2026, 10, 28 + n, 12);
const frase = async (db: any, chave: string) => fraseSituacao((await lerProblema(db, chave))!, '2026-11-28', 'do controlador');

async function preparar() {
  const m = bancoMemoria(cenario());
  const { riscos } = await getRiscos(m.db, HOJE);
  await sincronizarRiscos(m.db, HOJE, riscos);
  const chave = riscos[0].chave;
  return { ...m, riscos, chave };
}
const pedir = (db: any, chave: string) => pedirExplicacao(db, prefeito, HOJE, chave, '02');
const decidir = (db: any, chave: string) => registrarDecisao(db, prefeito, HOJE, chave, { texto: 'Corrigir até o fim do ano', orgaoCod: '02', prazo: '2026-12-10' });
const ultimoPonto = (t: Record<string, any[]>) => t.pontoAuditoria[t.pontoAuditoria.length - 1];

describe('registro dos riscos', () => {
  it('cada risco é registrado uma vez, levantado pelo sistema', async () => {
    const { db, tabelas, riscos } = await preparar();
    await sincronizarRiscos(db, dia(5), riscos);
    const problemas = await lerProblemas(db);
    expect(problemas).toHaveLength(riscos.length);
    expect(problemas.every((p) => p.origem === 'sistema' && p.estado.fase === 'levantado' && p.historico.length === 1)).toBe(true);
    expect(tabelas.problemaCompliance).toHaveLength(riscos.length);
  });

  it('o registro continua mesmo quando o número melhora e o risco some da tela', async () => {
    const { db, riscos } = await preparar();
    await sincronizarRiscos(db, dia(1), []);
    expect(await lerProblemas(db)).toHaveLength(riscos.length);
  });
});

describe('botões da Hoje', () => {
  it('pedir explicação: em análise, aguardando o responsável até a data; desfazer volta sem apagar', async () => {
    const { db, tabelas, chave } = await preparar();
    tabelas.responsavelSecretaria.push({ id: 1, orgaoCod: '02', nome: 'Responsável Fictício', cargo: '' });
    const ponto = await pedir(db, chave);
    expect(await frase(db, chave)).toBe('Em análise: aguardando resposta de Responsável Fictício · SECRETARIA DE EXEMPLO DE OBRAS até 05/12/2026.');
    await desfazerCobranca(db, prefeito, ponto.id);
    const p = (await lerProblema(db, chave))!;
    expect(p.estado.fase).toBe('levantado');
    expect(p.historico.map((e) => e.acao)).toEqual(['levantar', 'analisar', 'desfazer']);
  });

  it('levar ao controlador: em análise na Controladoria, e continua lá se o pedido de explicação for desfeito', async () => {
    const { db, chave } = await preparar();
    await levarAoControlador(db, 'nova-lima', prefeito, HOJE, chave);
    expect(await frase(db, chave)).toBe('Em análise: na Controladoria.');
    const ponto = await pedir(db, chave);
    await desfazerCobranca(db, prefeito, ponto.id);
    expect(await frase(db, chave)).toBe('Em análise: na Controladoria.');
  });
});

describe('do pedido à validação', () => {
  it('resposta antes da decisão continua em análise; depois dela, é a ciência', async () => {
    const { db, chave } = await preparar();
    const ponto = await pedir(db, chave);
    await responderComoSecretaria(db, { nome: 'Servidor', orgaoCod: '02' }, ponto.id, 'Explicação');
    expect((await lerProblema(db, chave))!.estado.fase).toBe('em_analise');
    expect(await frase(db, chave)).toContain('aguardando avaliação');
    await decidir(db, chave);
    expect((await lerProblema(db, chave))!.estado.fase).toBe('decidido');
    await responderComoSecretaria(db, { nome: 'Servidor', orgaoCod: '02' }, ponto.id, 'Ciente, já começamos');
    expect((await lerProblema(db, chave))!.estado.fase).toBe('em_acao');
  });

  it('só resolve com a conclusão da secretaria E a validação', async () => {
    const { db, tabelas, chave } = await preparar();
    await decidir(db, chave);
    const ponto = ultimoPonto(tabelas);
    await expect(mudarStatus(db, 'Pessoa', ponto.id, 'resolvido', 'ok')).rejects.toThrow('o controlador valida');
    await expect(mudarStatus(db, 'Pessoa', ponto.id, 'cancelado', 'x')).rejects.toThrow('desfaça a decisão');
    await expect(validarConclusao(db, 'Controladoria', HOJE, chave, 'documento')).rejects.toThrow('ainda não concluiu');
    expect(ultimoPonto(tabelas).status).toBe('aberto');
    await concluirComoSecretaria(db, { nome: 'Servidor', orgaoCod: '02' }, HOJE, ponto.id, 'Corrigido');
    expect(await frase(db, chave)).toContain('Falta a validação do controlador.');
    await validarConclusao(db, 'Controladoria', HOJE, chave, 'Relatório anexado');
    expect((await lerProblema(db, chave))!.estado).toMatchObject({ fase: 'resolvido', validadoPor: 'Controladoria' });
    expect(ultimoPonto(tabelas).status).toBe('resolvido');
    expect((await lerProblema(db, chave))!.historico.map((e) => e.para)).toEqual(['levantado', 'decidido', 'em_acao', 'resolvido']);
  });

  it('devolver reabre a cobrança', async () => {
    const { db, tabelas, chave } = await preparar();
    await decidir(db, chave);
    await informarConclusao(db, 'Pessoa', HOJE, chave, 'Feito');
    await devolverConclusao(db, 'Controladoria', HOJE, chave, 'Falta o comprovante');
    expect((await lerProblema(db, chave))!.estado).toMatchObject({ fase: 'em_acao', concluido: false });
    expect(ultimoPonto(tabelas).status).toBe('aberto');
  });

  it('outra secretaria não conclui o ponto', async () => {
    const { db, tabelas, chave } = await preparar();
    await decidir(db, chave);
    await expect(concluirComoSecretaria(db, { nome: 'Outro', orgaoCod: '03' }, HOJE, ultimoPonto(tabelas).id, 'Feito')).rejects.toThrow('Ponto não encontrado');
  });

  it('a decisão se desfaz só antes da ciência', async () => {
    const { db, tabelas, chave } = await preparar();
    await decidir(db, chave);
    await desfazerDecisao(db, 'Pessoa', HOJE, chave);
    expect((await lerProblema(db, chave))!.estado.fase).toBe('levantado');
    // a cobrança que só existia por causa da decisão deixa de valer, e continua registrada
    expect(tabelas.pontoAuditoria.map((p) => p.status)).toEqual(['cancelado']);
    await decidir(db, chave);
    await registrarEvento(db, 'Pessoa', { pontoId: ultimoPonto(tabelas).id, tipo: 'resposta', texto: 'Ciente' });
    await expect(desfazerDecisao(db, 'Pessoa', HOJE, chave)).rejects.toThrow('ainda não teve ciência');
  });

  it('decisão sem texto, com prazo passado ou sem secretaria é recusada e nada é gravado', async () => {
    const { db, tabelas, chave } = await preparar();
    const d = { texto: 'x', orgaoCod: '02', prazo: '2026-12-10' };
    for (const errado of [{ texto: '' }, { prazo: '2026-11-01' }, { orgaoCod: '' }])
      await expect(registrarDecisao(db, prefeito, HOJE, chave, { ...d, ...errado })).rejects.toThrow();
    expect(tabelas.pontoAuditoria).toHaveLength(0);
    expect((await lerProblema(db, chave))!.estado.fase).toBe('levantado');
  });

  it('encerrar a cobrança sem decisão não resolve o problema', async () => {
    const { db, chave } = await preparar();
    const ponto = await pedir(db, chave);
    await mudarStatus(db, 'Pessoa', ponto.id, 'resolvido', 'Explicação aceita');
    expect((await lerProblema(db, chave))!.estado.fase).toBe('em_analise');
    expect(await frase(db, chave)).toBe('Em análise: cobrança encerrada, falta decidir.');
  });

  it('a classificação da Controladoria fica no histórico', async () => {
    const { db, tabelas, chave } = await preparar();
    await levarAoControlador(db, 'nova-lima', prefeito, HOJE, chave);
    await aoClassificarApontamento(db, tabelas.apontamento[0] as any, 'improcedente', 'Documento conferido', 'Controladoria');
    const p = (await lerProblema(db, chave))!;
    expect(p.estado.fase).toBe('em_analise');
    expect(p.historico.at(-1)!.texto).toContain('classificou como improcedente');
  });
});

describe('registro da auditoria', () => {
  it('ponto aberto à mão tem a origem de quem abriu', async () => {
    const { db } = await preparar();
    const a = await criarPonto(db, 'Controladora', { orgaoCod: '02', titulo: 'Ponto da auditoria interna', perfil: 'controlador' });
    const b = await criarPonto(db, 'Assessoria', { orgaoCod: '03', titulo: 'Pedido do gabinete', perfil: 'assessor_governanca' });
    expect((await lerProblema(db, `ponto:${a.id}`))!.origem).toBe('controladoria');
    expect((await lerProblema(db, `ponto:${b.id}`))!.origem).toBe('gabinete');
  });

  it('cobranças abertas antes desta versão entram no registro com a data em que foram abertas', async () => {
    const { db, tabelas } = bancoMemoria(cenario());
    const antigo = { id: 7, orgaoCod: '02', orgaoNome: 'SECRETARIA DE EXEMPLO DE OBRAS', titulo: 'Cobrança antiga', baseLegal: '', origem: 'manual', origemRef: '',
      prazo: dia(-5), criadoPorPerfil: 'controlador', criadoPor: 'Controladora', criadoEm: dia(-20), status: 'respondido' };
    tabelas.pontoAuditoria.push(antigo);
    const p = (await problemasDosPontos(db, [antigo])).get('ponto:7')!;
    expect(p.estado.fase).toBe('em_analise');
    expect(p.historico[0].data).toBe('2026-11-08');
    await problemasDosPontos(db, [antigo]);
    expect(tabelas.problemaCompliance).toHaveLength(1);
  });
});

describe('permissões', () => {
  it('só o controlador valida; decidem Prefeito, Vice, Assessor e Controlador', () => {
    expect(Object.keys(PERFIS).filter((p) => pode(p, 'problema_validar'))).toEqual(['controlador']);
    expect(Object.keys(PERFIS).filter((p) => pode(p, 'auditoria_gerir'))).toEqual(['prefeito', 'vice_prefeito', 'assessor_governanca', 'controlador']);
  });
});

describe('resolvido sai da lista de trabalho', () => {
  async function resolver() {
    const c = await preparar();
    await levarAoControlador(c.db, 'nova-lima', prefeito, HOJE, c.chave);
    await decidir(c.db, c.chave);
    await informarConclusao(c.db, 'Pessoa', HOJE, c.chave, 'Feito');
    await validarConclusao(c.db, 'Controladoria', HOJE, c.chave, 'Documento conferido');
    return c;
  }

  it('sai dos riscos e das contagens, e o resumo avisa que o número continua', async () => {
    const { db, chave, riscos } = await resolver();
    const r = await getRiscos(db, HOJE);
    expect(r.riscos.map((x) => x.chave)).not.toContain(chave);
    expect(r.resolvidos.map((x) => x.chave)).toEqual([chave]);
    const resumo = await getResumo(db, HOJE);
    expect(resumo.graves + resumo.atencao).toBe(riscos.length - 1);
    expect(resumo.frase).toContain('1 assunto dado como resolvido ainda aparece nos números.');
    await expect(pedir(db, chave)).rejects.toThrow('não está mais na lista');
  });

  it('reabrir exige motivo, devolve à lista sem a cobrança antiga e não apaga o histórico', async () => {
    const { db, tabelas, chave } = await resolver();
    const antes = (await lerProblema(db, chave))!.historico.length;
    await expect(reabrirProblema(db, 'Pessoa', HOJE, chave, ' ')).rejects.toThrow('por que');
    await reabrirProblema(db, 'Pessoa', HOJE, chave, 'O número continua fora do limite');
    const risco = (await getRiscos(db, HOJE)).riscos.find((x) => x.chave === chave)!;
    expect(risco).toMatchObject({ cobranca: null, levado: null });
    expect((await lerProblema(db, chave))!.historico).toHaveLength(antes + 1);
    await levarAoControlador(db, 'nova-lima', prefeito, HOJE, chave);
    expect(await frase(db, chave)).toBe('Em análise: na Controladoria.');
    expect(tabelas.apontamento).toHaveLength(1);
  });
});

describe('auditoria interna', () => {
  it('cada apontamento ganha origem e fase uma vez só, com o andamento da cobrança que já existia', async () => {
    const { db, tabelas } = bancoMemoria(cenario());
    const quando = dia(-3);
    tabelas.pontoAuditoria.push({ id: 9, orgaoCod: '02', orgaoNome: 'SECRETARIA DE EXEMPLO DE OBRAS', titulo: 'Apontamento cobrado', baseLegal: '', origem: 'apontamento',
      origemRef: 'apontamento:1', prazo: dia(4), criadoPorPerfil: 'controlador', criadoPor: 'Controladora', criadoEm: quando, status: 'aberto' });
    const lista = [1, 2].map((id) => ({ id, chaveUnica: `X:${id}`, regraCodigo: 'X', resumo: 'Caso fictício', criadoEm: quando }));
    const regra = () => ({ titulo: 'Regra fictícia', baseLegal: 'Base fictícia' });
    const m = await problemasDosApontamentos(db, lista, regra);
    await problemasDosApontamentos(db, lista, regra);
    expect(m.get(1)!.estado.fase).toBe('em_analise');
    expect(m.get(2)!).toMatchObject({ origem: 'sistema', estado: { fase: 'levantado' } });
    expect(tabelas.problemaCompliance).toHaveLength(2);
  });
});
