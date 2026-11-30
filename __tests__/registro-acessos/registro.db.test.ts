// Registro de acessos com banco de TESTE (só roda com FIN_TESTE_BANCO=1): entrada, telas, saída,
// inatividade, falha sem senha, retenção, filtros e a rota restrita a administradores.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sessao = vi.hoisted(() => ({ atual: null as any }));
vi.mock('next-auth', () => ({ getServerSession: async () => sessao.atual }));

import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { authOptions } from '@/lib/auth';
import { aplicarRetencao, registrarAtividade, registrarEntrada, registrarSaida } from '@/lib/registroAcessos/registro';
import { telaDoPainel } from '@/lib/registroAcessos/regras';
import { GET } from '@/app/api/admin/acessos/route';

const EMAIL = 'acessos-admin@teste.local';
const OPERADOR = 'acessos-operador@teste.local';
const SENHA = 'Senha-De-Teste-987';
const cab = { 'x-forwarded-for': '200.10.0.5', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36' };
const autorizar = (email: string, senha: string) => (authOptions.providers[0] as any).options.authorize({ email, senha }, { headers: cab });
const ler = async (consulta = '') => {
  const r = await GET(new Request(`http://teste/api/admin/acessos${consulta}`));
  return { status: r.status, corpo: await r.json() };
};
const atras = (minutos: number) => new Date(Date.now() - minutos * 60_000);

let admin: { id: string; nome: string };
let operador: { id: string };

beforeEach(async () => {
  await prisma.accessLog.deleteMany({});
  const senha = await bcrypt.hash(SENHA, 4);
  const criar = (email: string, nome: string, perfil: string) =>
    prisma.user.upsert({ where: { email }, create: { email, nome, perfil, senha }, update: { senha, perfil, ativo: true } });
  admin = await criar(EMAIL, 'Admin de Teste', 'admin');
  operador = await criar(OPERADOR, 'Operador de Teste', 'operador');
  sessao.atual = { user: { id: admin.id } };
});

describe('registro de acessos', () => {
  it('entrar, abrir duas telas e sair: a rota mostra entrada, telas e saída', async () => {
    const u = await autorizar(EMAIL, SENHA);
    const a = { sessionKey: u.acessoChave, userId: u.id, userName: u.name, email: u.email };
    await registrarAtividade(a, cab, telaDoPainel('hoje'));
    await registrarAtividade(a, cab, telaDoPainel('hoje')); // repetida: conta uma vez
    await registrarAtividade(a, cab, { modulo: 'Compliance', tela: 'Contratos' });
    await registrarSaida(u.acessoChave);
    await registrarAtividade(a, cab); // sinal atrasado não reabre

    const { status, corpo } = await ler();
    expect(status).toBe(200);
    expect(corpo.acessos).toHaveLength(1);
    const [x] = corpo.acessos;
    expect(x).toMatchObject({
      pessoa: 'Admin de Teste', email: EMAIL, comoTerminou: 'saiu manualmente', inicio: 'login', online: false,
      ip: '200.10.0.5', dispositivo: 'Chrome no Windows (computador)', modulos: ['Governança', 'Compliance'],
    });
    expect(x.telas.map((t: any) => t.tela)).toEqual(['Governança > Hoje', 'Compliance > Contratos']);
    expect(x.entrada).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/);
    expect(x.saida).not.toBeNull();
    expect(corpo.resumo).toMatchObject({ onlineAgora: [], acessosHoje: 1, acessosUltimos7Dias: 1 });
  });

  it('fechar a aba sem sair: encerra por inatividade, com a saída igual à última atividade', async () => {
    await registrarEntrada({ sessionKey: 'parada', userId: admin.id, userName: admin.nome, email: EMAIL }, cab);
    const ultima = atras(16);
    await prisma.accessLog.updateMany({ data: { loginAt: atras(40), lastSeenAt: ultima } });
    await ler();
    const linha = await prisma.accessLog.findFirstOrThrow({ where: { sessionKey: 'parada' } });
    expect(linha.outcome).toBe('inatividade');
    expect(linha.logoutAt).toEqual(ultima);
    expect(linha.openKey).toBeNull();
  });

  it('quem volta depois da inatividade ganha uma linha nova; dentro do limite continua a mesma', async () => {
    const a = { sessionKey: 'volta', userId: admin.id, userName: admin.nome, email: EMAIL };
    await registrarEntrada(a, cab);
    await prisma.accessLog.updateMany({ data: { lastSeenAt: atras(14) } });
    await registrarAtividade(a, cab);
    expect(await prisma.accessLog.count()).toBe(1);
    await prisma.accessLog.updateMany({ data: { lastSeenAt: atras(20) } });
    await Promise.all([registrarAtividade(a, cab), registrarAtividade(a, cab)]); // duas abas juntas
    const linhas = await prisma.accessLog.findMany({ orderBy: { loginAt: 'asc' } });
    expect(linhas.map((l) => [l.outcome, l.origin])).toEqual([['inatividade', 'login'], ['em_uso', 'retorno']]);
    const { corpo } = await ler();
    expect(corpo.resumo.onlineAgora).toHaveLength(1);
    expect(corpo.acessos[0]).toMatchObject({ comoTerminou: 'ainda em uso', online: true });
  });

  it('senha errada aparece como falha e a senha não é gravada em lugar nenhum', async () => {
    expect(await autorizar(EMAIL, 'Errada-Secreta-555')).toBeNull();
    expect(await autorizar('ninguem@teste.local', 'Outra-Secreta-556')).toBeNull();
    const { corpo } = await ler();
    expect(corpo.resumo.tentativasFalhasUltimos7Dias).toBe(2);
    expect(corpo.resumo.acessosHoje).toBe(0);
    expect(corpo.acessos.map((a: any) => a.comoTerminou)).toEqual(['falha no login', 'falha no login']);
    const tudo = JSON.stringify(await prisma.accessLog.findMany({ include: { screens: true } })) + JSON.stringify(corpo);
    for (const segredo of ['Errada-Secreta-555', 'Outra-Secreta-556', SENHA]) expect(tudo).not.toContain(segredo);
  });

  it('quem não é administrador recebe 403: sem login, operador, rebaixado ou desativado', async () => {
    sessao.atual = null;
    expect((await ler()).status).toBe(403);
    sessao.atual = { user: { id: operador.id, perfil: 'admin' } }; // vale o cadastro, não a sessão
    expect((await ler()).status).toBe(403);
    sessao.atual = { user: { id: admin.id } };
    await prisma.user.update({ where: { id: admin.id }, data: { ativo: false } });
    const r = await ler();
    expect(r.status).toBe(403);
    expect(r.corpo.acessos).toBeUndefined();
  });

  it('filtros por pessoa, período e limite; data inválida é recusada', async () => {
    await registrarEntrada({ sessionKey: 'a', userId: admin.id, userName: admin.nome, email: EMAIL }, cab);
    await registrarEntrada({ sessionKey: 'o', userId: operador.id, userName: 'Operador de Teste', email: OPERADOR }, cab);
    await prisma.accessLog.updateMany({ where: { sessionKey: 'o' }, data: { loginAt: new Date('2026-03-10T02:00:00Z') } }); // 09/03 em Brasília
    expect((await ler('?usuario=operador')).corpo.acessos.map((a: any) => a.email)).toEqual([OPERADOR]);
    expect((await ler('?de=2026-03-09&ate=2026-03-09')).corpo.acessos).toHaveLength(1);
    expect((await ler('?de=2026-03-10&ate=2026-03-10')).corpo.acessos).toHaveLength(0);
    const um = (await ler('?limite=1')).corpo;
    expect(um.acessos.map((a: any) => a.email)).toEqual([EMAIL]); // o mais recente primeiro
    expect(um.totalEncontrado).toBe(2);
    expect((await ler('?de=10/03/2026')).status).toBe(400);
    expect((await ler('?limite=0')).status).toBe(400);
  });

  it('retenção apaga o que passou de 12 meses, junto com as telas', async () => {
    const a = { sessionKey: 'velha', userId: admin.id, userName: admin.nome, email: EMAIL };
    await registrarAtividade(a, cab, telaDoPainel('hoje'));
    await prisma.accessLog.updateMany({ data: { loginAt: new Date(Date.now() - 400 * 86_400_000) } });
    await aplicarRetencao(new Date(), true);
    expect(await prisma.accessLog.count()).toBe(0);
    expect(await prisma.accessLogScreen.count()).toBe(0);
  });
});
