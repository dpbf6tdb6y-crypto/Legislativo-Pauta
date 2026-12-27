// Leitura de documentos públicos em PDF, toda local: texto do próprio arquivo e, se for imagem, OCR (tesseract, quando instalado).
// Nada é enviado a serviço externo. CPF, e-mail e telefone são mascarados antes de gravar.
import crypto from 'crypto';
import { execFile } from 'child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';
import { normalizar } from './texto';

const rodar = promisify(execFile);
export type Confianca = 'alta' | 'media' | 'baixa';
export interface Campo { campo: string; valor: string; pagina: number; confianca: Confianca; trecho: string }
export interface Leitura { sha256: string; bytes: number; metodo: 'texto' | 'ocr' | ''; confianca: Confianca | ''; paginas: string[]; situacao: 'lido' | 'sem_texto'; erro: string }

export const MAX_PAGINAS_OCR = 40;

export function mascarar(t: string): string {
  return t
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}\s?-\s?\d{2}\b/g, '***.***.***-**')
    .replace(/(\bCPF\b[^\d\n]{0,20})\d{11}\b/gi, '$1***********')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail]')
    .replace(/\(\d{2}\)\s?9?\s?\d{4}[-\s]?\d{4}\b/g, '[telefone]');
}

/** Um texto que veio de fonte sem mapa de letras sai como lixo: mede a proporção de letras em palavras de verdade. */
export function textoLegivel(t: string): boolean {
  const limpo = t.replace(/\s+/g, '');
  if (limpo.length < 80) return false;
  return (t.match(/\b[A-Za-zÀ-ÿ]{3,}\b/g) ?? []).join('').length / limpo.length > 0.5;
}

async function ocr(pdf: Buffer): Promise<{ paginas: string[]; conf: number }> {
  const pasta = await mkdtemp(path.join(os.tmpdir(), 'ocr-'));
  try {
    const arq = path.join(pasta, 'd.pdf');
    await writeFile(arq, pdf);
    await rodar('pdftoppm', ['-r', '200', '-gray', '-l', String(MAX_PAGINAS_OCR), arq, path.join(pasta, 'p')], { timeout: 180000 });
    const paginas: string[] = [];
    let soma = 0, n = 0;
    for (const f of (await readdir(pasta)).filter((x) => x.endsWith('.pgm')).sort()) {
      const base = path.join(pasta, f.replace('.pgm', ''));
      await rodar('tesseract', [path.join(pasta, f), base, '-l', 'por', 'txt', 'tsv'], { timeout: 120000, env: { ...process.env, OMP_THREAD_LIMIT: '1' } }); // um núcleo só: o servidor é compartilhado
      paginas.push(await readFile(`${base}.txt`, 'utf8'));
      for (const l of (await readFile(`${base}.tsv`, 'utf8')).split('\n').slice(1)) { const c = Number(l.split('\t')[10]); if (c >= 0 && l.split('\t')[11]?.trim()) { soma += c; n++; } }
    }
    return { paginas, conf: n ? soma / n : 0 };
  } finally { await rm(pasta, { recursive: true, force: true }); }
}

export async function lerPdf(pdf: Buffer, usarOcr: typeof ocr | null = ocr): Promise<Leitura> {
  const base = { sha256: crypto.createHash('sha256').update(pdf).digest('hex'), bytes: pdf.length, erro: '' };
  if (!pdf.subarray(0, 1024).includes('%PDF')) return { ...base, metodo: '', confianca: '', paginas: [], situacao: 'sem_texto', erro: 'o arquivo não é PDF' };
  const { extractText, getDocumentProxy } = await import('unpdf');
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), { mergePages: false });
  const paginas = (text as string[]).map(mascarar);
  const legiveis = paginas.filter(textoLegivel).length;
  if (legiveis && legiveis >= paginas.length / 2) return { ...base, metodo: 'texto', confianca: legiveis >= paginas.length * 0.9 ? 'alta' : 'media', paginas, situacao: 'lido' };
  if (usarOcr) {
    try {
      const o = await usarOcr(pdf);
      if (o.paginas.some(textoLegivel)) return { ...base, metodo: 'ocr', confianca: o.conf >= 85 ? 'media' : 'baixa', paginas: o.paginas.map(mascarar), situacao: 'lido', erro: paginas.length > o.paginas.length ? `lidas ${o.paginas.length} de ${paginas.length} páginas` : '' };
      base.erro = 'imagem sem texto reconhecível';
    } catch (e: any) { base.erro = e?.code === 'ENOENT' ? 'documento digitalizado e leitor de imagem (OCR) não instalado' : `OCR falhou: ${String(e?.message ?? e).slice(0, 150)}`; }
  }
  return { ...base, metodo: '', confianca: '', paginas, situacao: 'sem_texto', erro: base.erro || 'documento digitalizado, sem texto' };
}

const PADROES: { campo: string; re: RegExp; grupo?: number; so1?: boolean }[] = [
  { campo: 'número do contrato', re: /\bCONTRATO(?: ADMINISTRATIVO)?\s*(?:N[º°O.]*\s*)+(\d{1,5}\s*\/\s*\d{4})/i, grupo: 1, so1: true },
  { campo: 'processo', re: /\bPROCESSO(?: ADMINISTRATIVO| LICITAT[ÓO]RIO)?\s*(?:N[º°O.]*\s*)+(\d{1,6}\s*\/\s*\d{4})/i, grupo: 1, so1: true },
  { campo: 'CNPJ', re: /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/ },
  { campo: 'valor', re: /\bvalor (?:total|global|estimado)[^.;\n]{0,120}?(R\$\s?[\d.]+,\d{2})/i, grupo: 1 },
  { campo: 'vigência', re: /\b(?:prazo de vig[êe]ncia|vig[êe]ncia (?:do contrato|deste contrato|contratual|ser[áa]))[^.;]{0,160}/i, so1: true },
  { campo: 'aditivo', re: /\b(?:\w+ )?TERMO (?:DE )?(?:ADITIVO|APOSTILAMENTO)[^.;\n]{0,80}/i, so1: true },
  { campo: 'fiscalização', re: /\b(?:fiscal|gestor(?:a)?) (?:do contrato|titular|t[ée]cnic[oa]|designad[oa])[^.;\n]{0,100}|\bdesignad[oa]s? (?:como|para)[^.;\n]{0,40}(?:fiscal|gestor)[^.;\n]{0,60}/i, so1: true },
  { campo: 'garantia', re: /\bgarantia (?:contratual|de execu[çc][ãa]o|da execu[çc][ãa]o)[^.;\n]{0,120}/i, so1: true },
  { campo: 'reajuste', re: /\b(?:reajust|repactua)\w*[^.;\n]{0,120}/i, so1: true },
  { campo: 'referência legal', re: /\bLei(?: Federal| Complementar| Municipal)?\s*(?:n[º°o.]*\s*)?\d{1,2}\.?\d{3}\s*(?:\/|,? de )\s*\d{2,4}/i },
  { campo: 'quantitativo', re: /\b\d{1,3}(?:\.\d{3})*(?:,\d+)?\s?(?:unidades|horas|metros|m²|m³|litros|quil[ôo]metros|km|di[áa]rias|toneladas|refei[çc][õo]es)\b/i },
];

/** Só devolve o que está escrito no documento, com a página e o trecho. */
export function extrairCampos(paginas: string[], conf: Confianca): Campo[] {
  const out: Campo[] = [], visto = new Set<string>();
  paginas.forEach((p, i) => {
    const t = p.replace(/\s+/g, ' ');
    for (const { campo, re, grupo, so1 } of PADROES) for (const m of t.matchAll(new RegExp(re.source, 'gi'))) {
      const valor = m[grupo ?? 0].trim().slice(0, 200), k = `${campo}|${so1 ? '' : normalizar(valor)}`;
      if (visto.has(k) || (!so1 && out.filter((x) => x.campo === campo).length >= 15)) continue;
      visto.add(k);
      out.push({ campo, valor, pagina: i + 1, confianca: conf, trecho: t.slice(Math.max(0, m.index! - 60), m.index! + m[0].length + 60).trim() });
    }
  });
  return out;
}
