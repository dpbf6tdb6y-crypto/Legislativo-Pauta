// Menu do Compliance: as áreas e a Administração (Projetos fica depois de Documentos para não mudar a tela inicial da Secretaria). Cada perfil vê só o que pode abrir.
import { pode, PODE_DO_MASTER, type Permissao } from './perfis';
import { PERFIS_GABINETE } from '@/lib/compliance/assuntos';

const B = '/dashboard/fazenda';
type Regra = Permissao | Permissao[] | null;

export interface ItemMenu { href: string; rotulo: string; p: Regra; /** outras rotas que acendem este item */ rotas?: string[] }
export interface GrupoMenu { rotulo: string; itens: ItemMenu[] }

export const GRUPOS: GrupoMenu[] = [
  { rotulo: 'Hoje', itens: [{ href: `${B}/hoje`, rotulo: 'Hoje', p: ['orcamento', 'chaves'] }] },
  { rotulo: 'Painel', itens: [{ href: `${B}/resumo`, rotulo: 'Painel', p: ['orcamento', 'contratos', 'apontamentos', 'folha', 'documentos', 'chaves', 'acessos'] }] },
  {
    rotulo: 'Finanças',
    itens: [
      { href: `${B}/orcamento`, rotulo: 'Orçamento e metas', p: 'orcamento' },
      { href: `${B}/receita`, rotulo: 'Receita', p: 'orcamento' },
      { href: `${B}/despesas`, rotulo: 'Despesas', p: 'orcamento' },
      { href: `${B}/limites`, rotulo: 'Limites legais', p: 'orcamento' },
    ],
  },
  { rotulo: 'Contratos', itens: [{ href: `${B}/contratos`, rotulo: 'Contratos', p: 'contratos' }] },
  { rotulo: 'Pessoal', itens: [{ href: `${B}/pessoal`, rotulo: 'Pessoal', p: 'folha' }] },
  {
    rotulo: 'Documentos',
    itens: [
      { href: `${B}/documentos`, rotulo: 'Para assinar', p: ['documentos', 'documentos_enviar'] },
      { href: `${B}/conferir`, rotulo: 'Conferir antes de assinar', p: 'conferir' },
    ],
  },
  { rotulo: 'Projetos', itens: [{ href: `${B}/projetos`, rotulo: 'Projetos', p: ['projetos', 'projetos_secretaria'] }] },
  {
    rotulo: 'Auditoria',
    itens: [
      { href: `${B}/apontamentos`, rotulo: 'Auditoria interna', p: 'apontamentos', rotas: [`${B}/regras`] },
      { href: `${B}/auditoria`, rotulo: 'Auditoria por secretaria', p: 'auditoria', rotas: [`${B}/reuniao`] },
      { href: `${B}/relatorio`, rotulo: 'Relatório de auditoria', p: 'apontamentos' },
      { href: `${B}/minha-secretaria`, rotulo: 'Minha secretaria', p: 'secretaria_responder' },
      { href: `${B}/parametros`, rotulo: 'Parâmetros e prazos', p: 'regras_aprovar' },
    ],
  },
  {
    rotulo: 'Administração',
    itens: [
      { href: `${B}/coleta`, rotulo: 'Situação da coleta', p: 'chaves' },
      { href: `${B}/acessos`, rotulo: 'Registro de acessos', p: 'acessos' },
      { href: `${B}/admin`, rotulo: 'Chaves e perfis', p: 'chaves' },
      { href: `${B}/painel-anterior`, rotulo: 'Painel anterior', p: ['orcamento', 'contratos', 'folha', 'chaves'] },
    ],
  },
];

/** Menu enxuto do gabinete (Prefeito, Vice-Prefeito e Assessor de Governança): sem Administração. */
export const GRUPOS_GABINETE: GrupoMenu[] = [
  { rotulo: 'Hoje', itens: [{ href: `${B}/hoje`, rotulo: 'Hoje', p: 'orcamento' }] },
  {
    rotulo: 'Contas e limites',
    itens: [
      { href: `${B}/limites`, rotulo: 'Limites legais', p: 'orcamento' },
      { href: `${B}/orcamento`, rotulo: 'Orçamento e metas', p: 'orcamento' },
      { href: `${B}/receita`, rotulo: 'Receita', p: 'orcamento' },
      { href: `${B}/despesas`, rotulo: 'Despesas', p: 'orcamento' },
      { href: `${B}/resumo`, rotulo: 'Painel completo', p: 'orcamento' },
    ],
  },
  { rotulo: 'Contratos', itens: [{ href: `${B}/contratos`, rotulo: 'Contratos', p: 'contratos' }] },
  { rotulo: 'Cobranças', itens: [{ href: `${B}/auditoria`, rotulo: 'Cobranças', p: 'auditoria', rotas: [`${B}/reuniao`, `${B}/apontamentos`, `${B}/regras`] }] },
  { rotulo: 'Para assinar', itens: [{ href: `${B}/documentos?aba=assinar`, rotulo: 'Para assinar', p: 'documentos', rotas: [`${B}/documentos`, `${B}/conferir`] }] },
];

export const MENU: ItemMenu[] = GRUPOS.flatMap((g) => g.itens);

const permite = (perfil: string, p: Regra) => !p || (Array.isArray(p) ? p.some((x) => pode(perfil, x)) : pode(perfil, p));

export function menuDoPerfil(perfil: string) {
  return MENU.filter((m) => permite(perfil, m.p));
}

/** Áreas que o perfil enxerga, só com os itens que ele pode abrir. */
export function gruposDoPerfil(perfil: string, master = false): GrupoMenu[] {
  const doMaster = (p: Regra) => master && p !== null && (Array.isArray(p) ? p : [p]).some((x) => PODE_DO_MASTER.includes(x));
  // o Master do SEGOV com perfil de gabinete continua com o acesso a Projetos
  const todos = PERFIS_GABINETE.includes(perfil) ? [...GRUPOS_GABINETE, ...(master ? GRUPOS.filter((g) => g.rotulo === 'Projetos') : [])] : GRUPOS;
  return todos.map((g) => ({ ...g, itens: g.itens.filter((i) => permite(perfil, i.p) || doMaster(i.p)) })).filter((g) => g.itens.length > 0);
}

/** Primeira tela que o perfil pode abrir. */
export function telaInicial(perfil: string) {
  return menuDoPerfil(perfil)[0]?.href ?? `${B}/sem-permissao`;
}
