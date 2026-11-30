// Regras do registro de acessos que não dependem do banco: configuração, nomes das telas,
// endereço e aparelho resumidos e horários de Brasília.

export const FUSO = 'America/Sao_Paulo';

/** Intervalo do sinal enviado pela aba visível. */
export const SINAL_MS = 90_000;
/** "Online agora": deu sinal neste intervalo (folga para um sinal perdido). */
export const ONLINE_MS = 5 * 60_000;

const inteiroPositivo = (bruto: string | undefined, padrao: number) => {
  const n = Number(bruto);
  return Number.isInteger(n) && n > 0 ? n : padrao;
};

/** Sem sinal por mais que isto, a sessão acabou (ACESSOS_INATIVIDADE_MIN, padrão 15). */
export const inatividadeMin = () => inteiroPositivo(process.env.ACESSOS_INATIVIDADE_MIN, 15);
/** Registros mais antigos que isto são apagados (ACESSOS_RETENCAO_MESES, padrão 12). */
export const retencaoMeses = () => inteiroPositivo(process.env.ACESSOS_RETENCAO_MESES, 12);

export function corteDeRetencao(agora: Date, meses = retencaoMeses()): Date {
  const d = new Date(agora);
  d.setUTCMonth(d.getUTCMonth() - meses);
  return d;
}

// ---------- telas ----------

export interface Tela { modulo: 'Governança' | 'Compliance'; tela: string }

// telas internas do painel de Governança (os mesmos nomes do menu dele; ver lib/projetosPrototipo/fonte.html)
const GOVERNANCA_PAINEL: Record<string, string> = {
  hoje: 'Hoje', painel: 'Dashboard', projetos: 'Todos os Projetos', projeto: 'Projeto (detalhe)', 'novo-projeto': 'Novo Projeto',
  portfolio: 'Portfólio', secretarias: 'Secretarias', gestores: 'Gestores', gestor: 'Gestor (detalhe)', sala: 'Sala de Situação',
  alertas: 'Alertas', pendencias: 'Pendências', riscos: 'Riscos', indicadores: 'Indicadores', relatorios: 'Relatórios',
  ficha: 'Ficha do projeto', 'plano-governo': 'Plano de Governo', configuracoes: 'Configurações', 'design-system': 'Design system',
};

const GOVERNANCA_PAGINAS: Record<string, string> = {
  '': 'Sala de Situação (projetos reais)', projetos: 'Secretarias e etapas', relatorio: 'Relatório de reunião',
};

const COMPLIANCE: Record<string, string> = {
  hoje: 'Hoje', resumo: 'Painel', orcamento: 'Orçamento e metas', receita: 'Receita', despesas: 'Despesas', limites: 'Limites legais',
  contratos: 'Contratos', pessoal: 'Pessoal', documentos: 'Para assinar', conferir: 'Conferir antes de assinar', projetos: 'Projetos',
  apontamentos: 'Auditoria interna', regras: 'Regras', auditoria: 'Auditoria por secretaria', reuniao: 'Reunião com a secretaria',
  relatorio: 'Relatório de auditoria', 'minha-secretaria': 'Minha secretaria', parametros: 'Parâmetros e prazos',
  coleta: 'Situação da coleta', acessos: 'Registro de acessos', admin: 'Chaves e perfis', 'painel-anterior': 'Painel anterior',
  modulos: 'Módulos', desligado: 'Módulo desligado', 'sem-permissao': 'Sem permissão',
};

const tem = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Tela interna do painel de Governança (só nomes conhecidos; qualquer outro texto é ignorado). */
export function telaDoPainel(nome: unknown): Tela | null {
  return typeof nome === 'string' && tem(GOVERNANCA_PAINEL, nome) ? { modulo: 'Governança', tela: GOVERNANCA_PAINEL[nome] } : null;
}

/**
 * Nome da tela a partir do endereço. Só devolve nomes destas listas: código de registro, matrícula
 * e filtros do endereço nunca são guardados. /dashboard/projetos devolve null: quem informa é o próprio painel.
 */
export function telaDaRota(caminho: unknown): Tela | null {
  if (typeof caminho !== 'string') return null;
  const partes = caminho.split(/[?#]/)[0].split('/').filter(Boolean);
  if (partes[0] !== 'dashboard') return null;
  const [, area, sub = '', ...resto] = partes;
  if (area === 'governanca') {
    if (!tem(GOVERNANCA_PAGINAS, sub)) return null;
    return { modulo: 'Governança', tela: GOVERNANCA_PAGINAS[sub] + (resto.length ? ' (detalhe)' : '') };
  }
  if (area === 'fazenda' && tem(COMPLIANCE, sub)) {
    const ultimo = resto[resto.length - 1];
    const complemento = !ultimo ? '' : ultimo === 'imprimir' ? ' (impressão)' : ultimo === 'novo' ? ' (novo)' : ' (detalhe)';
    return { modulo: 'Compliance', tela: COMPLIANCE[sub] + complemento };
  }
  return null; // inclui a entrada /dashboard/fazenda, que só redireciona
}

// ---------- endereço e aparelho ----------

export type Cabecalhos = Headers | Record<string, unknown> | undefined | null;

export function cabecalho(h: Cabecalhos, nome: string): string {
  if (!h) return '';
  const v = typeof (h as Headers).get === 'function' ? (h as Headers).get(nome) : (h as Record<string, unknown>)[nome];
  return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '');
}

/**
 * IP de quem acessou. Vale o que o servidor da frente escreveu: x-real-ip ou o ÚLTIMO item do
 * x-forwarded-for (os primeiros podem ser inventados por quem faz o pedido).
 */
export function ipDoPedido(h: Cabecalhos): string {
  const real = cabecalho(h, 'x-real-ip').trim();
  const lista = cabecalho(h, 'x-forwarded-for').split(',').map((s) => s.trim()).filter(Boolean);
  const ip = real || lista[lista.length - 1] || '';
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : '';
}

/** "Chrome no Windows (computador)" */
export function resumoDoAparelho(userAgent: string): string {
  const ua = userAgent || '';
  if (!ua) return 'não informado';
  const navegador = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge'
    : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /SamsungBrowser\//.test(ua) ? 'Samsung Internet'
    : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : 'outro navegador';
  const sistema = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'sistema não identificado';
  const tipo = /iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet'
    : /Mobile|iPhone/.test(ua) ? 'celular' : 'computador';
  return `${navegador} no ${sistema} (${tipo})`;
}

/** E-mail de uma tentativa falha. Se não parecer e-mail (ex.: senha digitada no campo errado), não é guardado. */
export function emailDaTentativa(bruto: unknown): string {
  const s = String(bruto ?? '').trim().toLowerCase();
  return s.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '(texto que não é um e-mail: não guardado)';
}

// ---------- horários ----------

const FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function partesEmBrasilia(d: Date) {
  return Object.fromEntries(FMT.formatToParts(d).map((p) => [p.type, p.value])) as Record<string, string>;
}

/** "30/11/2026 14:05:09" no horário de Brasília. */
export function dataHoraBrasilia(d: Date | null | undefined): string | null {
  if (!d) return null;
  const p = partesEmBrasilia(d);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
}

/** Dia de Brasília no formato AAAA-MM-DD. */
export function diaBrasilia(d: Date): string {
  const p = partesEmBrasilia(d);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Começo (00:00 de Brasília) do dia AAAA-MM-DD, em UTC. null = data inválida. Brasília é UTC−3 (sem horário de verão desde 2019). */
export function inicioDoDia(dia: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const d = new Date(`${dia}T00:00:00-03:00`);
  return !Number.isNaN(d.getTime()) && diaBrasilia(d) === dia ? d : null;
}

export const somaDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function duracaoLegivel(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}
