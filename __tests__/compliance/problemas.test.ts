// Origem, fase e histórico no banco do Compliance. Banco em memória, dados fictícios.
import { describe, expect, it } from 'vitest';
import { garantirProblema, lerProblema, origemDoPerfil, registrarAcao, type NovoProblema } from '@/lib/compliance/problemas';
import { dbDa } from '@/lib/financas/db';
import { bancoMemoria } from './bancoMemoria';

const NOVO: NovoProblema = {
  chave: 'hoje:educacao:2026', titulo: 'Mínimo da educação', gravidade: 'grave', origem: 'sistema',
  data: '2026-11-01', quem: 'Sistema', texto: 'Levantado pelo sistema.',
};
const d = (data: string, extra: Record<string, string> = {}) => ({ data, quem: 'Ana', texto: 'registro', ...extra });

function banco() {
  const m = bancoMemoria({});
  m.db.$transaction = async (f: (tx: unknown) => unknown) => f(m.db);
  return m;
}

describe('registro dos problemas', () => {
  it('registra uma vez só e mantém a data e a origem da primeira vez', async () => {
    const { db, tabelas } = banco();
    await garantirProblema(db, NOVO);
    const p = await garantirProblema(db, { ...NOVO, data: '2026-11-20', origem: 'gabinete' });
    expect(tabelas.problemaCompliance).toHaveLength(1);
    expect(p.origem).toBe('sistema');
    expect(p.historico).toHaveLength(1);
    expect(p.historico[0]).toMatchObject({ data: '2026-11-01', de: null, para: 'levantado' });
  });

  it('cada mudança acrescenta uma linha, e desfazer também', async () => {
    const { db, tabelas } = banco();
    await garantirProblema(db, NOVO);
    await registrarAcao(db, NOVO.chave, 'analisar', d('2026-11-02', { responsavel: 'Rui', prazo: '2026-11-09' }));
    await registrarAcao(db, NOVO.chave, 'decidir', d('2026-11-03', { responsavel: 'Rui', prazo: '2026-11-10' }));
    await registrarAcao(db, NOVO.chave, 'desfazer', d('2026-11-03'));
    const p = await lerProblema(db, NOVO.chave);
    expect(p!.estado).toMatchObject({ fase: 'em_analise', responsavel: 'Rui', prazo: '2026-11-09' });
    expect(p!.historico.map((e) => e.acao)).toEqual(['levantar', 'analisar', 'decidir', 'desfazer']);
    expect(tabelas.problemaEvento).toHaveLength(4);
  });

  it('uma mudança recusada não grava nada', async () => {
    const { db, tabelas } = banco();
    await garantirProblema(db, NOVO);
    await expect(registrarAcao(db, NOVO.chave, 'validar', d('2026-11-02'))).rejects.toThrow('ainda não concluiu');
    expect(tabelas.problemaEvento).toHaveLength(1);
  });

  it('a origem segue o perfil de quem abriu', () => {
    expect(['secretaria', 'prefeito', 'assessor_governanca', 'controlador'].map(origemDoPerfil)).toEqual(['gestor', 'gabinete', 'gabinete', 'controladoria']);
  });
});

describe('o histórico não se apaga', () => {
  // a recusa acontece antes de qualquer consulta: não precisa de banco
  const db = dbDa('nova-lima');

  it('recusa alterar ou apagar linha do histórico', async () => {
    await expect(db.problemaEvento.deleteMany({})).rejects.toThrow('não se apaga');
    await expect(db.problemaEvento.updateMany({ data: { texto: 'x' } })).rejects.toThrow('não se apaga');
    await expect(db.problemaEvento.update({ where: { id: 1 }, data: { texto: 'x' } })).rejects.toThrow('não se apaga');
    await expect(db.problemaEvento.delete({ where: { id: 1 } })).rejects.toThrow('não se apaga');
  });

  it('recusa apagar o problema', async () => {
    await expect(db.problemaCompliance.deleteMany({})).rejects.toThrow('não se apaga');
  });
});
