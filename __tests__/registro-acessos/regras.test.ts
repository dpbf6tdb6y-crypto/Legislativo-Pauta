// Registro de acessos: regras sem banco, e a garantia de que falha no registro não atrapalha o login.
import { afterEach, describe, expect, it, vi } from 'vitest';

const banco = vi.hoisted(() => {
  const quebrado = () => Promise.reject(Object.assign(new Error('banco fora do ar: segredo123'), { code: 'P1001' }));
  const tabela = { create: quebrado, findMany: quebrado, findFirst: quebrado, findUnique: quebrado, updateMany: quebrado, deleteMany: quebrado };
  return { modo: { travado: false }, prisma: { accessLog: tabela, accessLogScreen: tabela, user: {}, auditLog: {} } as any };
});
vi.mock('@/lib/prisma', () => ({ prisma: banco.prisma }));

import {
  corteDeRetencao, dataHoraBrasilia, emailDaTentativa, inicioDoDia, ipDoPedido, resumoDoAparelho, telaDaRota, telaDoPainel,
} from '@/lib/registroAcessos/regras';
import { registrarAtividade, registrarEntrada, registrarFalha, registrarSaida, semAtrapalhar } from '@/lib/registroAcessos/registro';
import { authOptions } from '@/lib/auth';
import bcrypt from 'bcryptjs';

afterEach(() => vi.restoreAllMocks());

describe('nome das telas', () => {
  it('Compliance e Governança, sem guardar código, matrícula nem filtro', () => {
    expect(telaDaRota('/dashboard/fazenda/hoje')).toEqual({ modulo: 'Compliance', tela: 'Hoje' });
    expect(telaDaRota('/dashboard/fazenda/pessoal/12345?nome=Maria')).toEqual({ modulo: 'Compliance', tela: 'Pessoal (detalhe)' });
    expect(telaDaRota('/dashboard/fazenda/projetos/7/imprimir')).toEqual({ modulo: 'Compliance', tela: 'Projetos (impressão)' });
    expect(telaDaRota('/dashboard/governanca')).toEqual({ modulo: 'Governança', tela: 'Sala de Situação (projetos reais)' });
    expect(telaDoPainel('hoje')).toEqual({ modulo: 'Governança', tela: 'Hoje' });
  });

  it('o que está fora dos dois módulos, ou é texto desconhecido, não vira tela', () => {
    for (const r of ['/dashboard', '/dashboard/segov', '/dashboard/projetos', '/dashboard/fazenda', '/dashboard/fazenda/constructor', 42]) {
      expect(telaDaRota(r)).toBeNull();
    }
    for (const n of ['toString', 'qualquer texto', '', null]) expect(telaDoPainel(n)).toBeNull();
  });

  it('todas as telas do painel de Governança têm nome', async () => {
    const { readFileSync } = await import('node:fs');
    const fonte = readFileSync('lib/projetosPrototipo/fonte.html', 'utf8');
    const nomes = new Set(Array.from(fonte.matchAll(/^VIEWS(?:\.([a-z]+)|\['([a-z-]+)'\]) =/gm), (m) => m[1] ?? m[2]));
    expect(nomes.size).toBeGreaterThan(15);
    for (const n of Array.from(nomes)) expect(telaDoPainel(n), n).not.toBeNull();
  });
});

describe('endereço, aparelho, e-mail e horários', () => {
  it('IP: o que o servidor da frente escreveu', () => {
    expect(ipDoPedido({ 'x-forwarded-for': '1.1.1.1, 200.10.0.5' })).toBe('200.10.0.5');
    expect(ipDoPedido(new Headers({ 'x-real-ip': '200.10.0.9', 'x-forwarded-for': '1.1.1.1' }))).toBe('200.10.0.9');
    expect(ipDoPedido({ 'x-forwarded-for': '<script>' })).toBe('');
    expect(ipDoPedido(undefined)).toBe('');
  });

  it('aparelho resumido', () => {
    expect(resumoDoAparelho('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'))
      .toBe('Chrome no Windows (computador)');
    expect(resumoDoAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'))
      .toBe('Safari no iPhone (celular)');
  });

  it('tentativa falha: texto que não é e-mail não é guardado', () => {
    expect(emailDaTentativa(' Pessoa@Exemplo.com ')).toBe('pessoa@exemplo.com');
    expect(emailDaTentativa('MinhaSenha!123')).not.toContain('Senha!');
    expect(emailDaTentativa('Senha@123')).not.toContain('123');
  });

  it('horários de Brasília', () => {
    expect(dataHoraBrasilia(new Date('2026-11-30T02:15:00Z'))).toBe('29/11/2026 23:15:00');
    expect(inicioDoDia('2026-11-30')!.toISOString()).toBe('2026-11-30T03:00:00.000Z');
    expect(inicioDoDia('2026-02-31')).toBeNull();
    expect(inicioDoDia('30/11/2026')).toBeNull();
    expect(corteDeRetencao(new Date('2026-11-30T12:00:00Z'), 12).toISOString()).toBe('2025-11-30T12:00:00.000Z');
  });
});

describe('erro no registro não atrapalha', () => {
  const dados = { sessionKey: 's', userId: 'u', userName: 'U', email: 'u@exemplo.com' };

  it('com o banco do registro fora do ar, nada estoura e o aviso não repete os dados', async () => {
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(registrarEntrada(dados, {})).resolves.toBeUndefined();
    await expect(registrarFalha('u@exemplo.com', {})).resolves.toBeUndefined();
    await expect(registrarSaida('s')).resolves.toBeUndefined();
    await expect(registrarAtividade(dados, {})).resolves.toBeUndefined();
    expect(aviso).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(aviso.mock.calls)).not.toContain('segredo123');
  });

  it('banco travado: desiste depois do limite', async () => {
    const inicio = Date.now();
    await semAtrapalhar('teste', () => new Promise(() => {}), 100);
    expect(Date.now() - inicio).toBeLessThan(1000);
  });

  it('o login continua funcionando com o registro quebrado', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const senha = await bcrypt.hash('senha-de-teste', 4);
    banco.prisma.user.findUnique = async () => ({ id: 'u', nome: 'U', email: 'u@exemplo.com', senha, ativo: true, perfil: 'admin' });
    banco.prisma.auditLog.create = async () => ({});
    const autorizar = (authOptions.providers[0] as any).options.authorize;
    const certo = await autorizar({ email: 'u@exemplo.com', senha: 'senha-de-teste' }, { headers: {} });
    expect(certo).toMatchObject({ id: 'u', email: 'u@exemplo.com' });
    await expect(autorizar({ email: 'u@exemplo.com', senha: 'errada' }, { headers: {} })).resolves.toBeNull();
    await expect(authOptions.events!.signOut!({ token: { id: 'u', acessoChave: 's' } } as any)).resolves.toBeUndefined();
  });
});
