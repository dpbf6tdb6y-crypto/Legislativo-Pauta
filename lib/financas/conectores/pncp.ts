// PNCP (Portal Nacional de Contratações Públicas): API pública de consulta, sem senha.
// Manual: https://www.gov.br/pncp/pt-br/pncp/integre-se-ao-pncp
import { centavos } from '@/lib/financas/dinheiro';
import { docVisivel } from '@/lib/financas/contratos/texto';
import { lerJson, type OpcoesHttp } from './publico';

const CONSULTA = 'https://pncp.gov.br/api/consulta/v1';
const DADOS = 'https://pncp.gov.br/api/pncp/v1';

const dia = (s: unknown): Date | null => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '')); return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`) : null; };
const instante = (s: unknown): Date | null => { if (!s) return null; const t = String(s); const d = new Date(/Z|[+-]\d\d:\d\d$/.test(t) ? t : `${t}Z`); return isNaN(d.getTime()) ? null : d; };
const txt = (s: unknown) => (s === null || s === undefined ? '' : String(s).trim());
const dinheiro = (v: unknown): bigint | null => (v === null || v === undefined || v === '' ? null : centavos(Number(v).toFixed(2)));
const aaaammdd = (d: Date) => d.toISOString().slice(0, 10).replaceAll('-', '');

export interface ContratoPncpC {
  numeroControle: string; numeroCompra: string; orgaoCnpj: string; ano: number; sequencial: number; numero: string; processo: string; tipo: string; categoria: string;
  receita: boolean; objeto: string; unidade: string; fornecedorDoc: string; fornecedorNome: string; valorInicial: bigint; valorGlobal: bigint; valorAcumulado: bigint | null;
  assinatura: Date | null; inicio: Date | null; fim: Date | null; publicadoEm: Date | null; atualizadoNaFonte: Date | null;
}

export function lerContratoPncp(c: any): ContratoPncpC {
  const doc = txt(c.niFornecedor);
  const inicial = dinheiro(c.valorInicial) ?? 0n;
  return {
    numeroControle: txt(c.numeroControlePNCP), numeroCompra: txt(c.numeroControlePncpCompra ?? c.numeroControlePNCPCompra), orgaoCnpj: txt(c.orgaoEntidade?.cnpj), ano: Number(c.anoContrato), sequencial: Number(c.sequencialContrato),
    numero: txt(c.numeroContratoEmpenho), processo: txt(c.processo), tipo: txt(c.tipoContrato?.nome), categoria: txt(c.categoriaProcesso?.nome), receita: c.receita === true,
    objeto: txt(c.objetoContrato), unidade: txt(c.unidadeOrgao?.nomeUnidade),
    // pessoa física: o CPF completo não é guardado
    fornecedorDoc: docVisivel(doc), fornecedorNome: txt(c.nomeRazaoSocialFornecedor),
    valorInicial: inicial, valorGlobal: dinheiro(c.valorGlobal) ?? inicial, valorAcumulado: dinheiro(c.valorAcumulado),
    assinatura: dia(c.dataAssinatura), inicio: dia(c.dataVigenciaInicio), fim: dia(c.dataVigenciaFim), publicadoEm: dia(c.dataPublicacaoPncp), atualizadoNaFonte: instante(c.dataAtualizacao),
  };
}

/** Contratos do órgão num período (até 365 dias). "publicacao" para a primeira carga; "atualizacao" para o dia a dia. */
export async function contratosPncp(cnpj: string, de: Date, ate: Date, por: 'publicacao' | 'atualizacao', op?: OpcoesHttp): Promise<ContratoPncpC[]> {
  const out: ContratoPncpC[] = [];
  for (let pagina = 1; ; pagina++) {
    const r = await lerJson<any>(`${CONSULTA}/contratos${por === 'atualizacao' ? '/atualizacao' : ''}?dataInicial=${aaaammdd(de)}&dataFinal=${aaaammdd(ate)}&cnpjOrgao=${cnpj}&pagina=${pagina}&tamanhoPagina=500`, op);
    if (!r) return out; // 204: nada no período
    if (!Array.isArray(r.data)) throw new Error('PNCP: resposta em formato não esperado');
    out.push(...r.data.map(lerContratoPncp));
    if (pagina >= Number(r.totalPaginas ?? 1)) {
      if (Number(r.totalRegistros ?? out.length) !== out.length) throw new Error(`PNCP: vieram ${out.length} de ${r.totalRegistros} contratos`); // não grava metade
      return out;
    }
  }
}

export interface TermoC {
  sequencial: number; numero: string; tipo: string; objeto: string; fundamento: string; acrescimoSupressao: boolean; mudaVigencia: boolean; mudaFornecedor: boolean;
  valorAcrescido: bigint | null; valorGlobal: bigint | null; prazoDias: number | null; assinatura: Date | null; inicio: Date | null; fim: Date | null; publicadoEm: Date | null; excluido: boolean;
}
export const lerTermo = (t: any): TermoC => ({
  sequencial: Number(t.sequencialTermoContrato), numero: txt(t.numeroTermoContrato), tipo: txt(t.tipoTermoContratoNome ?? t.tipoTermoContrato?.nome ?? t.tipoTermoContrato), objeto: txt(t.objetoTermoContrato),
  fundamento: txt(t.fundamentoLegal), acrescimoSupressao: t.qualificacaoAcrescimoSupressao === true, mudaVigencia: t.qualificacaoVigencia === true, mudaFornecedor: t.qualificacaoFornecedor === true,
  valorAcrescido: dinheiro(t.valorAcrescido), valorGlobal: dinheiro(t.valorGlobal), prazoDias: t.prazoAditadoDias ?? null, assinatura: dia(t.dataAssinatura), inicio: dia(t.dataVigenciaInicio), fim: dia(t.dataVigenciaFim),
  publicadoEm: dia(t.dataPublicacaoPncp), excluido: t.excluido === true,
});

export interface DocumentoC { url: string; titulo: string; tipo: string; publicadoEm: Date | null }
const lerDocumento = (d: any): DocumentoC => ({ url: txt(d.url ?? d.uri).replace(/^http:/, 'https:'), titulo: txt(d.titulo), tipo: txt(d.tipoDocumentoNome), publicadoEm: dia(d.dataPublicacaoPncp) });
const ativo = (d: any) => d.statusAtivo !== false;

type Ref = { orgaoCnpj: string; ano: number; sequencial: number };
const lista = async (url: string, op?: OpcoesHttp): Promise<any[]> => { const r = await lerJson<any>(url, op); return Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []; };
const doContrato = (c: Ref) => `${DADOS}/orgaos/${c.orgaoCnpj}/contratos/${c.ano}/${c.sequencial}`;

export const termosPncp = async (c: Ref, op?: OpcoesHttp) => (await lista(`${doContrato(c)}/termos`, op)).map(lerTermo);
export const documentosContrato = async (c: Ref, op?: OpcoesHttp) => (await lista(`${doContrato(c)}/arquivos`, op)).filter(ativo).map(lerDocumento).filter((d) => d.url);
export const documentosTermo = async (c: Ref, termo: number, op?: OpcoesHttp) => (await lista(`${doContrato(c)}/termos/${termo}/arquivos`, op)).filter(ativo).map(lerDocumento).filter((d) => d.url);

/** "22934889000117-1-000123/2025" -> partes do endereço da compra */
export function partesCompra(numeroControle: string): Ref | null {
  const m = /^(\d{14})-1-(\d+)\/(\d{4})$/.exec(numeroControle);
  return m ? { orgaoCnpj: m[1], sequencial: Number(m[2]), ano: Number(m[3]) } : null;
}
const daCompra = (c: Ref) => `${DADOS}/orgaos/${c.orgaoCnpj}/compras/${c.ano}/${c.sequencial}`;
export const documentosCompra = async (c: Ref, op?: OpcoesHttp) => (await lista(`${daCompra(c)}/arquivos`, op)).filter(ativo).map(lerDocumento).filter((d) => d.url);

/** Amparo legal que o órgão declarou na compra, como "Lei 14.133/2021, Art. 75, VIII". */
export const fundamentoCompra = async (c: Ref, op?: OpcoesHttp) => txt((await lerJson<any>(`${CONSULTA}/orgaos/${c.orgaoCnpj}/compras/${c.ano}/${c.sequencial}`, op))?.amparoLegal?.nome);

export interface ItemC { item: number; sequencial: number; descricao: string; unidade: string; quantidade: string; valorUnitario: string; fornecedorDoc: string; data: Date | null }
/** Itens com preço homologado (o estimado não entra na comparação). */
export async function itensCompra(c: Ref, op?: OpcoesHttp): Promise<ItemC[]> {
  const out: ItemC[] = [];
  for (const i of await lista(`${daCompra(c)}/itens?pagina=1&tamanhoPagina=500`, op)) {
    if (!i.temResultado) continue;
    for (const r of await lista(`${daCompra(c)}/itens/${i.numeroItem}/resultados`, op)) {
      if (r.valorUnitarioHomologado == null || r.dataCancelamento) continue;
      const doc = txt(r.niFornecedor);
      out.push({ item: Number(i.numeroItem), sequencial: Number(r.sequencialResultado ?? 1), descricao: txt(i.descricao), unidade: txt(i.unidadeMedida), quantidade: txt(r.quantidadeHomologada ?? i.quantidade), valorUnitario: txt(r.valorUnitarioHomologado), fornecedorDoc: doc.length === 14 ? doc : '', data: dia(r.dataResultado) });
    }
  }
  return out;
}
