// Cadastros federais de sanções (CEIS e CNEP), pelo arquivo aberto que a CGU publica todo dia. Sem chave de acesso.
import { normalizar } from '@/lib/financas/contratos/texto';
import { lerPublico, type OpcoesHttp } from './publico';

export type Cadastro = 'CEIS' | 'CNEP';
export interface SancaoC {
  cadastro: Cadastro; codigo: string; documento: string; nome: string; categoria: string; inicio: Date | null; fim: Date | null;
  orgao: string; uf: string; esfera: string; abrangencia: string; fundamento: string; processo: string;
}

/** CSV com ; e aspas, como a CGU publica. */
export function* linhasCsv(t: string): Generator<string[]> {
  let campo = '', linha: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; }
    else if (c === '"') aspas = true;
    else if (c === ';') { linha.push(campo); campo = ''; }
    else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); yield linha; linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); yield linha; }
}

const data = (s: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim()); return m ? new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00Z`) : null; };

/** Acha a coluna pelo começo do nome, para resistir a mudança de ordem. Falta de coluna essencial é erro, não lista vazia. */
// a CGU escreve "ABRAGÊNCIA" no título da coluna: as duas grafias são aceitas
export function lerSancoes(csv: string, cadastro: Cadastro, documentos: Set<string>): { total: number; achadas: SancaoC[] } {
  const it = linhasCsv(csv), cab = (it.next().value as string[] | undefined)?.map(normalizar) ?? [];
  const col = (...nomes: string[]) => cab.findIndex((c) => nomes.some((n) => c.startsWith(n)));
  const c = {
    codigo: col('CODIGO DA SANCAO'), doc: col('CPF OU CNPJ DO SANCIONADO', 'CPF CNPJ DO SANCIONADO'), nome: col('NOME DO SANCIONADO'), categoria: col('CATEGORIA DA SANCAO', 'TIPO DE SANCAO'), inicio: col('DATA INICIO SANCAO', 'DATA INICIO DA SANCAO'),
    fim: col('DATA FINAL SANCAO', 'DATA FINAL DA SANCAO', 'DATA FIM'), orgao: col('ORGAO SANCIONADOR'), uf: col('UF ORGAO SANCIONADOR'), esfera: col('ESFERA ORGAO SANCIONADOR'), abrangencia: col('ABRAGENCIA', 'ABRANGENCIA'), fundamento: col('FUNDAMENTACAO LEGAL', 'DESCRICAO DA FUNDAMENTACAO'), processo: col('NUMERO DO PROCESSO'),
  };
  for (const k of ['doc', 'nome', 'categoria', 'inicio'] as const) if (c[k] < 0) throw new Error(`${cadastro}: coluna "${k}" não encontrada no arquivo`);
  const achadas: SancaoC[] = [];
  let total = 0;
  for (const l of it) {
    if (l.length < cab.length - 1) continue;
    total++;
    const v = (i: number) => (i < 0 || /^sem informa/i.test(l[i] ?? '') ? '' : (l[i] ?? '').trim()), documento = v(c.doc).replace(/\D/g, '');
    if (documento.length !== 14 || !documentos.has(documento)) continue; // só empresas que contratam com o município
    achadas.push({ cadastro, codigo: v(c.codigo) || `${v(c.processo)}|${v(c.inicio)}`, documento, nome: v(c.nome), categoria: v(c.categoria), inicio: data(v(c.inicio)), fim: data(v(c.fim)), orgao: v(c.orgao), uf: v(c.uf), esfera: v(c.esfera), abrangencia: v(c.abrangencia), fundamento: v(c.fundamento), processo: v(c.processo) });
  }
  return { total, achadas };
}

/** Baixa o arquivo mais novo (procura até 7 dias para trás) e devolve o CSV. */
export async function baixarCadastro(cadastro: Cadastro, hoje: Date, op?: OpcoesHttp): Promise<{ csv: string; referencia: Date }> {
  for (let i = 0; i < 7; i++) {
    const d = new Date(hoje.getTime() - i * 86400000), dia = d.toISOString().slice(0, 10).replaceAll('-', '');
    let r;
    try { r = await lerPublico(`https://portaldatransparencia.gov.br/download-de-dados/${cadastro.toLowerCase()}/${dia}`, op); }
    catch (e: any) { if (/HTTP 403/.test(e?.message ?? '')) continue; throw e; } // o arquivo do dia ainda não existe
    if (r.status !== 200 || r.bruto.subarray(0, 2).toString() !== 'PK') continue;
    const xlsx = await import('xlsx'); // o leitor de zip já vem no pacote do Excel
    const CFB = xlsx.CFB ?? (xlsx as unknown as { default: typeof xlsx }).default.CFB; // o coletor roda fora do Next e recebe o pacote por outro caminho
    const zip = CFB.read(r.bruto, { type: 'buffer' });
    const arq = zip.FileIndex.find((f: { name: string }) => /\.csv$/i.test(f.name));
    if (!arq?.content) throw new Error(`${cadastro}: arquivo sem CSV`);
    return { csv: Buffer.from(arq.content as Uint8Array).toString('latin1'), referencia: new Date(`${d.toISOString().slice(0, 10)}T00:00:00Z`) };
  }
  throw new Error(`${cadastro}: nenhum arquivo nos últimos 7 dias`);
}
