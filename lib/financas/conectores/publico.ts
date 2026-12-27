// Leitura educada das fontes públicas novas (PNCP, CGU e cadastro do CNPJ): só hosts conhecidos, uma requisição por vez,
// com pausa entre elas, limite de tempo e poucas tentativas. Nunca usa senha nem contorna bloqueio.
export const HOSTS_PUBLICOS = new Set(['pncp.gov.br', 'portaldatransparencia.gov.br', 'dadosabertos-download.cgu.gov.br', 'brasilapi.com.br']);

export class FonteIndisponivel extends Error {}

export interface OpcoesHttp { buscar?: typeof fetch; esperasMs?: number[]; pausaMs?: number; limiteMs?: number; maxBytes?: number }
export interface RespostaPublica { status: number; bruto: Buffer; tipo: string; url: string }

const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
let ultima = 0;

export function conferirEndereco(url: string) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !HOSTS_PUBLICOS.has(u.hostname)) throw new Error(`endereço fora das fontes públicas conhecidas: ${u.hostname}`);
  return u;
}

async function corpo(r: Response, max: number): Promise<Buffer> {
  if (Number(r.headers.get('content-length') ?? 0) > max) throw new Error(`arquivo maior que ${Math.round(max / 1048576)} MB`);
  if (!r.body) return Buffer.alloc(0);
  const partes: Uint8Array[] = [];
  let n = 0;
  const leitor = r.body.getReader();
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    n += value.length;
    if (n > max) { await leitor.cancel(); throw new Error(`arquivo maior que ${Math.round(max / 1048576)} MB`); }
    partes.push(value);
  }
  return Buffer.concat(partes);
}

/** 200, 204 e 404 voltam para quem chamou; 429, 5xx e queda de rede tentam de novo; o resto é erro na hora. */
export async function lerPublico(url: string, op: OpcoesHttp = {}): Promise<RespostaPublica> {
  const { buscar = fetch, esperasMs = [3000, 10000], pausaMs = 300, limiteMs = 90000, maxBytes = 60 * 1048576 } = op;
  for (let i = 0; ; i++) {
    let espera = esperasMs[i];
    try {
      let atual = url;
      for (let salto = 0; ; salto++) {
        conferirEndereco(atual); // cada redirecionamento também é conferido
        const falta = ultima + pausaMs - Date.now();
        if (falta > 0) await dormir(falta);
        ultima = Date.now();
        const r = await buscar(atual, { headers: { 'User-Agent': 'segov-gestao/1.0', Accept: '*/*' }, redirect: 'manual', signal: AbortSignal.timeout(limiteMs) });
        const destino = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
        if (destino) {
          if (salto >= 4) throw new Error('redirecionamentos demais');
          atual = new URL(destino, atual).toString();
          continue;
        }
        if (r.status === 429 || r.status >= 500) {
          const pedido = Number(r.headers.get('retry-after'));
          if (espera !== undefined && pedido > 0) espera = Math.max(espera, Math.min(pedido * 1000, 60000));
          throw new FonteIndisponivel(`HTTP ${r.status} em ${new URL(atual).hostname}`);
        }
        if (r.status !== 200 && r.status !== 204 && r.status !== 404) throw new Error(`HTTP ${r.status} em ${new URL(atual).hostname}`);
        return { status: r.status, bruto: await corpo(r, maxBytes), tipo: r.headers.get('content-type') ?? '', url: atual };
      }
    } catch (e: any) {
      const passageiro = e instanceof FonteIndisponivel || e?.name === 'TimeoutError' || e instanceof TypeError; // TypeError = falha de rede do fetch
      if (!passageiro || espera === undefined) throw passageiro && !(e instanceof FonteIndisponivel) ? new FonteIndisponivel(`sem resposta de ${new URL(url).hostname}`) : e;
      await dormir(espera);
    }
  }
}

export async function lerJson<T>(url: string, op?: OpcoesHttp): Promise<T | null> {
  const r = await lerPublico(url, op);
  if (r.status !== 200 || !r.bruto.length) return null;
  return JSON.parse(r.bruto.toString('utf-8')) as T;
}
