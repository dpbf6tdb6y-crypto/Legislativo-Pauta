// Regras comuns de origem, fase e histórico (lib/problemas/modelo.ts).
import { describe, expect, it } from 'vitest';
import { cargoDe, rotuloCargo } from '@/lib/cargos';
import { aplicar, desfazer, fraseSituacao, levantar, lugarDaFase, ultimoDesfazivel, type Situacao } from '@/lib/problemas/modelo';

const d = (data: string, extra: Record<string, string> = {}) => ({ data, quem: 'Ana', texto: 'registro', ...extra });
const novo = () => levantar(d('2026-11-01'));
const decidido = () => aplicar(novo(), 'decidir', d('2026-11-02', { responsavel: 'Renata Coutinho', prazo: '2026-11-06' }));

describe('transições', () => {
  it('segue as cinco fases e só resolve com conclusão E validação', () => {
    let s: Situacao = aplicar(novo(), 'analisar', d('2026-11-02'));
    expect(s.estado.fase).toBe('em_analise');
    s = aplicar(s, 'decidir', d('2026-11-03', { responsavel: 'Rui', prazo: '2026-11-10' }));
    s = aplicar(s, 'ciencia', d('2026-11-04'));
    expect(s.estado.fase).toBe('em_acao');
    expect(() => aplicar(s, 'validar', d('2026-11-05'))).toThrow('ainda não concluiu');
    s = aplicar(s, 'concluir', d('2026-11-05'));
    expect(s.estado).toMatchObject({ fase: 'em_acao', concluido: true });
    s = aplicar(s, 'validar', d('2026-11-06'));
    expect(s.estado).toMatchObject({ fase: 'resolvido', validadoPor: 'Ana', resolvidoEm: '2026-11-06' });
    expect(s.historico.map((e) => e.para)).toEqual(['levantado', 'em_analise', 'decidido', 'em_acao', 'em_acao', 'resolvido']);
  });

  it('a resposta dada antes da decisão continua em análise', () => {
    expect(aplicar(aplicar(novo(), 'analisar', d('2026-11-02')), 'ciencia', d('2026-11-03')).estado.fase).toBe('em_analise');
  });

  it('decisão sem responsável ou prazo é recusada', () => {
    expect(() => aplicar(novo(), 'decidir', d('2026-11-02'))).toThrow('responsável e prazo');
  });

  it('resolvido não muda, mas pode ser reaberto sem perder o histórico', () => {
    const r = aplicar(aplicar(decidido(), 'concluir', d('2026-11-03')), 'validar', d('2026-11-04'));
    expect(() => aplicar(r, 'analisar', d('2026-11-05'))).toThrow('já está resolvido');
    const aberto = aplicar(r, 'reabrir', d('2026-11-05'));
    expect(aberto.estado.fase).toBe('levantado');
    expect(aberto.historico).toHaveLength(r.historico.length + 1);
  });
});

describe('histórico', () => {
  it('nunca apaga nem altera o que já estava registrado', () => {
    const antes = decidido();
    const copia = JSON.stringify(antes);
    const depois = desfazer(antes, d('2026-11-03'));
    expect(JSON.stringify(antes)).toBe(copia);
    expect(depois.historico.slice(0, 2)).toEqual(antes.historico);
    expect(depois.historico).toHaveLength(3);
    expect(depois.estado.fase).toBe('levantado');
  });

  it('desfazer duas vezes volta dois passos e depois não há mais o que desfazer', () => {
    let s = aplicar(decidido(), 'ciencia', d('2026-11-03'));
    s = desfazer(desfazer(s, d('2026-11-04')), d('2026-11-04'));
    expect(s.estado.fase).toBe('levantado');
    expect(ultimoDesfazivel(s.historico)).toBe(-1);
    expect(() => desfazer(s, d('2026-11-05'))).toThrow('Não há o que desfazer');
  });

  it('uma anotação não é o que se desfaz', () => {
    const s = desfazer(aplicar(decidido(), 'anotar', d('2026-11-03')), d('2026-11-04'));
    expect(s.estado.fase).toBe('levantado');
  });
});

describe('frase, lugar e cargo', () => {
  it('diz com quem está e há quanto tempo venceu', () => {
    const s = aplicar(decidido(), 'ciencia', d('2026-11-03'));
    expect(fraseSituacao(s, '2026-11-25')).toBe('Em ação com Renata Coutinho · prazo vencido há 19 dias.');
    expect(fraseSituacao(aplicar(novo(), 'analisar', d('2026-11-02', { responsavel: 'Rui', prazo: '2026-11-30' })), '2026-11-25'))
      .toBe('Em análise: aguardando resposta de Rui até 30/11/2026.');
    expect(fraseSituacao(aplicar(s, 'concluir', d('2026-11-04')), '2026-11-25', 'do controlador'))
      .toBe('Concluído por Renata Coutinho. Falta a validação do controlador.');
  });

  it('cada fase tem um único lugar de trabalho', () => {
    expect((['levantado', 'em_analise', 'decidido', 'em_acao', 'resolvido'] as const).map(lugarDaFase)).toEqual(
      ['riscos_e_problemas', 'riscos_e_problemas', 'acoes_e_prazos', 'acoes_e_prazos', 'registro']);
  });

  it('o cargo do cadastro vale mais que o do perfil do Compliance', () => {
    expect(cargoDe({ cargo: 'Prefeito', gestaoPerfil: 'assessor_governanca' })).toBe('Prefeito');
    expect(cargoDe({ cargo: null, gestaoPerfil: 'vice_prefeito' })).toBe('Vice-Prefeito');
    expect(rotuloCargo('Vice-Prefeito')).toBe('Vice-Prefeita');
    expect(rotuloCargo('Prefeito')).toBe('Prefeito');
    expect(cargoDe({ cargo: 'Imperador', gestaoPerfil: 'controlador' })).toBe(null);
  });
});
