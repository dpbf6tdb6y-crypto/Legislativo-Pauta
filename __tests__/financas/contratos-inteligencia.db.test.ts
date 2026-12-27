// Inteligência de contratos com banco: coleta incremental, repetição, fontes fora do ar, regras, permissões e isolamento.
// TODOS OS DADOS SÃO SINTÉTICOS (prefeituras de teste); as respostas do PNCP e da CGU são simuladas aqui dentro.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const sessao = vi.hoisted(() => ({ id: '' }));
vi.mock('next-auth', async (orig) => ({ ...(await orig() as object), getServerSession: async () => (sessao.id ? { user: { id: sessao.id } } : null) }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

import * as XLSX from 'xlsx';
import { dbDa, prismaSistema } from '@/lib/financas/db';
import { executarColeta } from '@/lib/financas/coleta/executar';
import { coletarFontesPublicas } from '@/lib/financas/contratos/coleta';
import { apontamentosLigados, carregarContrato, carregarVisao, situacaoDados } from '@/lib/financas/contratos/consultas';
import { executarRegras, REGRAS } from '@/lib/financas/regras/motor';
import { problemasDosApontamentos, validarConclusao } from '@/lib/compliance/ciclo';
import { gerarRelatorio, lerRelatorio } from '@/lib/financas/auditoria/relatorio';
import { PERFIS } from '@/lib/financas/perfis';
import { decidirRegra } from '@/app/dashboard/fazenda/(modulos)/acoes';
import { decidirVinculo, registrarDocumento, revisarSemelhanca } from '@/app/dashboard/fazenda/(modulos)/contratos/acoes';

const P = 'intel-teste', OUTRA = 'intel-outra', DEMO = path.resolve('__tests__/financas/fixtures/demo');
const op = { ano: 2026, meses: [0, 10], folha: [] as string[], empenhos: true, contratos: true, siconfi: false, log: () => {}, esperasAbrirMs: [1] };
let pasta: string;
const trocar = (arq: string, f: (s: string) => string) => fs.writeFileSync(path.join(pasta, arq), f(fs.readFileSync(path.join(pasta, arq), 'utf8')));
const aprovar = (id: string, codigo: string, dados = {}) => dbDa(id).regra.updateMany({ where: { codigo }, data: { estado: 'aprovada', ...dados } });
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

beforeAll(async () => {
  process.env.FIN_DADOS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-intel-'));
  pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'fin-intel-csv-'));
  fs.cpSync(DEMO, pasta, { recursive: true });
  for (const [id, p] of [[P, pasta], [OUTRA, DEMO]])
    await prismaSistema.prefeitura.upsert({ where: { id }, update: {}, create: { id, nome: `TESTE ${id}`, uf: 'MG', ibge: 77, conector: 'arquivo', conectorConfig: JSON.stringify({ pasta: p }) } });
  for (const id of [P, OUTRA]) await executarColeta(id, op);
});

describe('coleta incremental e histórico', () => {
  it('a primeira carga não inventa mudanças; repetir não duplica nada', async () => {
    const db = dbDa(P), conta = async () => [await db.contrato.count(), await db.empenho.count(), await db.pagamento.count(), await db.alteracaoRegistro.count(), await db.semelhancaContrato.count()];
    const antes = await conta();
    expect(antes[3]).toBe(0);
    await executarColeta(P, op);
    expect(await conta()).toEqual(antes);
  });
  it('mudança de valor, contrato novo, pagamento novo e contrato que sumiu ficam no histórico; nada é apagado', async () => {
    const db = dbDa(P), n = await db.contrato.count();
    trocar('contratos.csv', (s) => `${s.trim().split('\n').filter((l) => !l.startsWith('1;')).join('\n').replace(';5000000;5000000;', ';5000000;9000000;')}\n3;0012;2026;2026-03-01;2026-03-01;2027-02-28;2026-03-02;ORGAO OFICIAL;LIMPEZA DEMO;SERVICOS;Contrato Vigente;100;100;0003/2026;PREGAO;33333333000133;FORNECEDOR SEM CONTRATO\n`);
    trocar('eventos.csv', (s) => `${s.trim()}\n100;P;2003;P03;2026-10-20;4000000\n`);
    await executarColeta(P, op);
    const h = await db.alteracaoRegistro.findMany();
    expect(h.find((x) => x.campo === 'valor atual')).toMatchObject({ tipo: 'alterado', fonte: 'portal' });
    expect(h.find((x) => x.campo === 'valor atual')!.novo).toMatch(/90\.000,00/);
    expect(h.filter((x) => x.entidade === 'contrato').map((x) => x.tipo).sort()).toEqual(['alterado', 'novo', 'sumiu']);
    expect(h.find((x) => x.campo === 'pagamento')).toMatchObject({ tipo: 'novo', entidade: 'empenho' });
    expect(h.every((x) => x.coletaId)).toBe(true);
    expect(await db.contrato.count()).toBe(n + 1);
    expect((await db.contrato.findFirst({ where: { idOrigem: 1 } }))!.sumiuEm).not.toBeNull();
    await expect(db.alteracaoRegistro.deleteMany({})).rejects.toThrow(/não se apaga/);
  });
  it('depois de sumir, a repetição não registra o sumiço de novo', async () => {
    const db = dbDa(P), n = await db.alteracaoRegistro.count();
    await executarColeta(P, op);
    expect(await db.alteracaoRegistro.count()).toBe(n);
  });
});

describe('fontes públicas (respostas simuladas)', () => {
  const NL = 'nova-lima', C = { numeroControlePNCP: '22934889000117-2-000001/2026', numeroControlePncpCompra: '22934889000117-1-000009/2026', orgaoEntidade: { cnpj: '22934889000117' }, anoContrato: 2026, sequencialContrato: 1, numeroContratoEmpenho: '9001/2026', processo: '1', tipoContrato: { nome: 'Contrato (termo inicial)' }, objetoContrato: 'TESTE', niFornecedor: '44444444000144', nomeRazaoSocialFornecedor: 'EMPRESA TESTE', valorInicial: 100, valorGlobal: 100, dataAssinatura: '2026-01-05', dataPublicacaoPncp: '2026-04-01T10:00:00', dataAtualizacao: '2026-04-01T10:00:00' };
  let contratos = [C], termos: object[] = [], fora = false;
  const pedidos: string[] = [];
  const zip = () => { const cfb = XLSX.CFB.utils.cfb_new(); const cab = '"CÓDIGO DA SANÇÃO";"CPF OU CNPJ DO SANCIONADO";"NOME DO SANCIONADO";"CATEGORIA DA SANÇÃO";"DATA INÍCIO SANÇÃO";"DATA FINAL SANÇÃO"\n'; XLSX.CFB.utils.cfb_add(cfb, 'x.csv', Buffer.from(cab + Array.from({ length: 120 }, (_, i) => `"${i}";"${i ? '99999999000199' : '44444444000144'}";"T";"Declaração de Inidoneidade";"01/01/2026";""`).join('\n'), 'latin1')); return XLSX.CFB.write(cfb, { fileType: 'zip', type: 'buffer' } as any) as unknown as Buffer; };
  const buscar = (async (u: string) => {
    pedidos.push(u);
    const j = (x: unknown) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    if (fora && u.includes('pncp')) return new Response('', { status: 503 });
    if (u.includes('/consulta/v1/contratos')) { const v = u.includes('dataInicial=2026') || u.includes('atualizacao') || u.includes('dataFinal=2026') ? contratos : []; return v.length ? j({ data: v, totalPaginas: 1, totalRegistros: v.length }) : new Response(null, { status: 204 }); }
    if (u.endsWith('/termos')) return j(termos);
    if (u.includes('/itens?')) return j([{ numeroItem: 1, descricao: 'ITEM TESTE', unidadeMedida: 'UN', quantidade: 2, temResultado: true }]);
    if (u.endsWith('/resultados')) return j([{ sequencialResultado: 1, valorUnitarioHomologado: 50, quantidadeHomologada: 2, niFornecedor: '44444444000144', dataResultado: '2026-01-02' }]);
    if (u.endsWith('/contratos/2026/1/arquivos')) return j([{ url: 'https://pncp.gov.br/doc/1', titulo: 'Contrato 9001', tipoDocumentoNome: 'Contrato' }]);
    if (u.endsWith('/arquivos')) return j([]);
    if (u.endsWith('/doc/1')) return new Response('isto não é pdf', { status: 200 });
    if (u.includes('download-de-dados')) return new Response(new Uint8Array(zip()), { status: 200 });
    return new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  const rodar = (dia: string) => coletarFontesPublicas(dbDa(NL), NL, null, { http: { buscar, esperasMs: [1], pausaMs: 0 }, hoje: new Date(`${dia}T12:00:00Z`) });

  it('primeira carga: contrato, item, documento e sanção; o documento ilegível fica com o motivo', async () => {
    const db = dbDa(NL);
    await db.contrato.create({ data: { prefeituraId: NL, idOrigem: 990001, numero: '9001', ano: 2026, publicacaoVeiculo: '', objeto: 'TESTE SINTETICO', tipo: '', situacao: 'Contrato Vigente', valorInicial: 10000n, valorAtual: 10000n, processo: '', modalidade: 'PREGAO', fornecedorDoc: '44444444000144', fornecedorNome: 'EMPRESA TESTE' } });
    await rodar('2026-06-01');
    const p = (await db.contratoPncp.findMany())[0], c = (await db.contrato.findFirst({ where: { idOrigem: 990001 } }))!;
    expect(p).toMatchObject({ vinculo: 'confirmado', contratoId: c.id });
    expect(await db.itemContratacao.count()).toBe(1);
    expect((await db.sancaoFornecedor.findMany()).map((s) => s.cadastro).sort()).toEqual(['CEIS', 'CNEP']);
    expect(await db.documentoPublico.findFirst()).toMatchObject({ situacao: 'sem_texto', erro: 'o arquivo não é PDF', contratoId: c.id });
    const v = (await carregarContrato(db, c.id))!;
    expect(v.verificacoes[0].situacao).toBe('incompleto');
    expect(v.sancoes).toHaveLength(2);
  });
  it('repetir usa a data de atualização, não duplica e não relê detalhe que não mudou', async () => {
    pedidos.length = 0;
    await rodar('2026-06-02');
    expect(pedidos.filter((u) => u.includes('/consulta/'))).toHaveLength(1);
    expect(pedidos.find((u) => u.includes('/consulta/'))).toMatch(/atualizacao\?dataInicial=20260529/);
    expect(pedidos.some((u) => u.endsWith('/termos'))).toBe(false);
    expect(await dbDa(NL).contratoPncp.count()).toBe(1);
  });
  it('aditivo novo e valor alterado entram no histórico', async () => {
    contratos = [{ ...C, valorGlobal: 130, dataAtualizacao: '2026-06-03T10:00:00' }];
    termos = [{ sequencialTermoContrato: 1, numeroTermoContrato: '1/2026', tipoTermoContratoNome: 'Termo Aditivo', qualificacaoAcrescimoSupressao: true, valorAcrescido: 30, dataAssinatura: '2026-06-01', dataPublicacaoPncp: '2026-06-03' }];
    await rodar('2026-06-04');
    const h = await dbDa(NL).alteracaoRegistro.findMany({ where: { fonte: 'pncp' } });
    expect(h.map((x) => `${x.entidade}:${x.tipo}:${x.campo}`)).toEqual(expect.arrayContaining(['pncp:alterado:valor global', 'termo:novo:']));
    const db = dbDa(NL), c = (await db.contrato.findFirst({ where: { idOrigem: 990001 } }))!;
    // acréscimo de 30% e publicação depois do prazo: as regras enxergam
    const achou = async (k: string) => (await REGRAS.find((r) => r.codigo === k)!.avaliar(db, REGRAS.find((r) => r.codigo === k)!.parametrosPadrao)).filter((a) => a.entidadeId === String(c.id));
    expect(await achou('IC03')).toHaveLength(1);
    expect(await achou('IC11')).toHaveLength(2);
    expect((await achou('IC03'))[0].evidencias!.length).toBeGreaterThan(2);
  });
  it('fonte fora do ar: fica registrada, as outras seguem e o que já foi lido continua', async () => {
    fora = true;
    await rodar('2026-06-05');
    const db = dbDa(NL), f = await db.fonteColeta.findMany();
    expect(f.find((x) => x.fonte === 'pncp')).toMatchObject({ falhasSeguidas: 1, erro: expect.stringMatching(/503/) });
    expect(f.find((x) => x.fonte === 'pncp')!.ultimoSucesso!.toISOString()).toMatch(/^2026-06-04/);
    expect(f.find((x) => x.fonte === 'sancoes')!.falhasSeguidas).toBe(0);
    expect(await db.contratoPncp.count()).toBe(1);
    fora = false;
    await rodar('2026-06-06');
    expect(await db.fonteColeta.findFirst({ where: { fonte: 'pncp' } })).toMatchObject({ falhasSeguidas: 0, erro: '' });
  });
  it('sem a fonte lida, a regra diz que falta dado em vez de "em ordem"', async () => {
    const r = await gerarRelatorio(dbDa(P), P, 'TESTE'), c = lerRelatorio(r).conteudo;
    expect(c.itens.find((i) => i.codigo === 'IC06')).toMatchObject({ situacao: 'sem_dado', observacao: expect.stringMatching(/PNCP ainda não rodou/) });
    expect((await situacaoDados(dbDa(P))).limitacoes.join(' ')).toMatch(/ainda não lidas/);
  });
});

describe('regras, apontamentos e encerramento', () => {
  it('regra não aprovada não gera apontamento; aprovada gera uma vez, com evidência e versão', async () => {
    const db = dbDa(P);
    await executarRegras(P);
    expect(await db.apontamento.count()).toBe(0);
    await aprovar(P, 'IC16'); await aprovar(P, 'IC12');
    await executarRegras(P); await executarRegras(P);
    const a = await db.apontamento.findMany();
    expect(a.map((x) => x.regraCodigo).sort()).toEqual(['IC16']);
    expect(new Set(a.map((x) => x.chaveUnica)).size).toBe(a.length);
    expect(a.every((x) => JSON.parse(x.evidencias).length > 0 && x.limitacoes && x.regraVersao === 1)).toBe(true);
  });
  it('se o cálculo mudou depois da aprovação, a regra para até nova aprovação', async () => {
    const db = dbDa(P);
    await aprovar(P, 'IC12', { versaoAprovada: 0 });
    expect((await executarRegras(P)).aguardandoAprovacao).toEqual(['IC12']);
    await aprovar(P, 'IC12', { versaoAprovada: 1 });
    expect(await db.apontamento.count({ where: { regraCodigo: 'IC12', cessouEm: { not: null } } })).toBe(0);
  });
  it('a situação que some dos dados é marcada, mas só o controlador encerra', async () => {
    const db = dbDa(P);
    trocar('empenhos.csv', (s) => s.replace('MEDICAO CONTRATO 10/2026', 'MEDICAO SEM CITACAO').replace('MANUTENCAO OUTUBRO', 'MANUTENCAO CONTRATO 77/2026'));
    await executarColeta(P, op);
    trocar('empenhos.csv', (s) => s.replace('MANUTENCAO CONTRATO 77/2026', 'MANUTENCAO OUTUBRO'));
    await executarColeta(P, op);
    const a = (await db.apontamento.findFirst({ where: { regraCodigo: 'IC12', chaveUnica: { contains: '77/2026' } } }))!;
    expect(a.cessouEm).not.toBeNull();
    expect(a.status).toBe('para_analise');
    await problemasDosApontamentos(db, [a], () => undefined);
    const fase = async () => (await apontamentosLigados(db)).find((x) => x.id === a.id)!.fase;
    expect(await fase()).toBe('levantado');
    await expect(validarConclusao(db, 'Controlador', new Date(), `apontamento:${a.id}`, 'ok')).rejects.toThrow();
    expect(Object.entries(PERFIS).filter(([, x]) => x.pode.includes('problema_validar')).map(([k]) => k)).toEqual(['controlador']);
  });
  it('relatório emitido não muda quando os dados mudam', async () => {
    const db = dbDa(P), r = await gerarRelatorio(db, P, 'TESTE'), c = lerRelatorio(r).conteudo;
    expect(c.listaApontamentos!.length).toBe(await db.apontamento.count());
    expect(c.municipio).toMatch(/TESTE/);
    await db.apontamento.updateMany({ where: {}, data: { resumo: 'outro texto' } });
    const depois = (await db.relatorioAuditoria.findFirst({ where: { id: r.id } }))!;
    expect(depois.sha256).toBe(r.sha256);
    expect(lerRelatorio(depois).integro).toBe(true);
    expect(depois.conteudo).not.toContain('outro texto');
  });
});

describe('permissões (na prefeitura do sistema)', () => {
  const NL = 'nova-lima', como = (p: string) => { sessao.id = `intel-${p}`; };
  beforeAll(async () => {
    for (const p of ['controlador', 'financeiro', 'secretaria'])
      await prismaSistema.user.upsert({ where: { id: `intel-${p}` }, update: {}, create: { id: `intel-${p}`, nome: `TESTE ${p}`, email: `${p}@teste.invalid`, senha: 'x', perfil: 'master', gestaoPerfil: p, ativo: true } as any });
  });
  it('só o controlador aprova regra, e a decisão fica guardada com o texto lido', async () => {
    const f = () => form({ codigo: 'IC14', estado: 'aprovada', versao: '1' });
    sessao.id = ''; await expect(decidirRegra(f())).rejects.toThrow(/Sem permissão/);
    como('financeiro'); await expect(decidirRegra(f())).rejects.toThrow(/Sem permissão/);
    como('controlador'); await expect(decidirRegra(form({ codigo: 'IC14', estado: 'aprovada', versao: '9' }))).rejects.toThrow(/mudou/);
    await decidirRegra(f()); await decidirRegra(form({ codigo: 'IC14', estado: 'desligada', versao: '1' }));
    const h = await dbDa(NL).regraDecisao.findMany({ where: { codigo: 'IC14' }, orderBy: { id: 'asc' } });
    expect(h.map((x) => x.estado)).toEqual(['aprovada', 'desligada']);
    expect(JSON.parse(h[0].definicao).baseLegal).toMatch(/12\.527/);
  });
  it('vínculo: financeiro não decide; o controlador confirma e isso vale mais que a dedução', async () => {
    const db = dbDa(NL), c = (await db.contrato.findFirst({ where: { idOrigem: 990001 } }))!;
    const cria = (idOrigem: number, credorDoc: string) => db.empenho.create({ data: { prefeituraId: NL, idOrigem, numero: `9${idOrigem}`, ano: 2026, data: new Date('2026-02-01'), tipo: 'GLOBAL', orgao: 'TESTE', unidade: '', credorDoc, credorNome: 'EMPRESA TESTE', processo: '', natureza: '', contaDespesa: '339039', fonte: '', funcao: '', subfuncao: '', programa: '', projeto: '', descricao: 'SEM CITACAO', valor: 5000n, anulado: 0n, aLiquidar: 0n, aPagar: 0n } as any });
    const e = await cria(990001, c.fornecedorDoc), alheio = await cria(990002, '55555555000155');
    const f = (decisao: string, empenhoId = e.id) => form({ contratoId: String(c.id), empenhoId: String(empenhoId), decisao, texto: 'nota de empenho anexada ao processo de teste' });
    como('financeiro'); await expect(decidirVinculo(f('confirmado'))).rejects.toThrow(/Sem permissão/);
    como('controlador'); await expect(decidirVinculo(f('confirmado', alheio.id))).rejects.toThrow(/credor/);
    await decidirVinculo(f('confirmado'));
    expect((await carregarContrato(db, c.id))!.c.conc.confirmado.empenhado).toBe(5000n);
    await decidirVinculo(f('recusado'));
    expect((await carregarContrato(db, c.id))!.c.conc.situacao).not.toBe('confirmada');
    expect(await db.alteracaoRegistro.count({ where: { entidade: 'vinculo' } })).toBe(2);
    await registrarDocumento(form({ contratoId: String(c.id), item: 'Estudo técnico preliminar', situacao: 'inexistente', texto: 'conferido no processo de teste, folha 10' }));
    expect((await carregarContrato(db, c.id))!.verificacoes.find((v) => v.item === 'Estudo técnico preliminar')!.situacao).toBe('inexistente');
  });
  it('revisão de semelhança exige explicação e fica com o nome', async () => {
    const db = dbDa(NL), c = (await db.contrato.findFirst({ where: { idOrigem: 990001 } }))!;
    const p = await db.semelhancaContrato.create({ data: { prefeituraId: NL, contratoAId: c.id, contratoBId: c.id + 1, classificacao: 'sobreposicao', textoBp: 8000 } });
    como('controlador'); await expect(revisarSemelhanca(form({ id: String(p.id), revisao: 'justificavel', texto: 'ok' }))).rejects.toThrow(/Explique/);
    await revisarSemelhanca(form({ id: String(p.id), revisao: 'justificavel', texto: 'termo de referência, item 3: escolas diferentes' }));
    expect(await db.semelhancaContrato.findFirst({ where: { id: p.id } })).toMatchObject({ revisao: 'justificavel', revisaoPor: 'TESTE controlador' });
  });
});

it('uma prefeitura não vê nem muda os dados da outra', async () => {
  const a = await carregarVisao(dbDa(P)), b = await carregarVisao(dbDa(OUTRA));
  const idsA = new Set(a.map((l) => l.c.id));
  expect(b.length).toBeGreaterThan(0);
  expect(b.some((l) => idsA.has(l.c.id))).toBe(false);
  expect(await dbDa(OUTRA).alteracaoRegistro.count()).toBe(0);
  expect(await dbDa(OUTRA).apontamento.count()).toBe(0);
  expect(await carregarContrato(dbDa(OUTRA), a[0].c.id)).toBeNull();
  await dbDa(OUTRA).contrato.updateMany({ where: { id: a[0].c.id }, data: { objeto: 'INVASAO' } });
  expect((await dbDa(P).contrato.findFirst({ where: { id: a[0].c.id } }))!.objeto).not.toBe('INVASAO');
});
