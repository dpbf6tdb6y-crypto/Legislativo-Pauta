// Cargo da pessoa no gabinete. Hoje serve para a saudação e o menu curto da aba Governança.
// Não dá nem tira permissão: o acesso continua vindo do perfil e dos acessos por menu.
export const CARGOS = ['Prefeito', 'Vice-Prefeito', 'Assessor de Governança'] as const;

export type Cargo = (typeof CARGOS)[number];

/** Só aceita os cargos da lista; qualquer outro valor vira "sem cargo". */
export const normalizaCargo = (valor: unknown): Cargo | null =>
  (CARGOS as readonly unknown[]).includes(valor) ? (valor as Cargo) : null;

/**
 * Como o cargo aparece na tela. O valor gravado no banco continua o da lista CARGOS,
 * que a aba Governança compara letra por letra.
 */
export const rotuloCargo = (cargo: string): string => (cargo === 'Vice-Prefeito' ? 'Vice-Prefeita' : cargo);

// O Compliance também tem perfis com o nome desses cargos (lib/financas/perfis.ts).
const CARGO_DO_PERFIL: Record<string, Cargo> = {
  prefeito: 'Prefeito', vice_prefeito: 'Vice-Prefeito', assessor_governanca: 'Assessor de Governança',
};

/** Fonte única do cargo nos dois módulos: vale o do cadastro; sem ele, o do perfil do Compliance. */
export const cargoDe = (u: { cargo?: string | null; gestaoPerfil?: string | null }): Cargo | null =>
  normalizaCargo(u.cargo) ?? CARGO_DO_PERFIL[u.gestaoPerfil ?? ''] ?? null;
