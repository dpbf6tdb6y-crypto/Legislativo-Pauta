// Cadastro público do CNPJ: dados abertos da Receita Federal, servidos sem senha pela BrasilAPI.
// O CPF dos sócios já vem mascarado da própria Receita.
import { centavos } from '@/lib/financas/dinheiro';
import { data } from './abaco/leitores';
import { lerJson, type OpcoesHttp } from './publico';

export interface SocioC { nome: string; documento: string; entrada: string }
export interface EmpresaC { cnpj: string; nome: string; abertura: Date | null; situacao: string; atividade: string; capital: bigint | null; socios: string }

export function lerEmpresa(j: Record<string, any>, cnpj: string): EmpresaC {
  if (String(j.cnpj ?? '').replace(/\D/g, '') !== cnpj) throw new Error(`CNPJ ${cnpj}: a resposta é de outra empresa`);
  const socios: SocioC[] = (j.qsa ?? []).map((s: any) => ({ nome: String(s.nome_socio ?? '').trim(), documento: String(s.cnpj_cpf_do_socio ?? '').trim(), entrada: String(s.data_entrada_sociedade ?? '') })).filter((s: SocioC) => s.nome);
  return {
    cnpj, nome: String(j.razao_social ?? ''), abertura: data(String(j.data_inicio_atividade ?? '')), situacao: String(j.descricao_situacao_cadastral ?? ''),
    atividade: String(j.cnae_fiscal_descricao ?? ''), capital: j.capital_social === null || j.capital_social === undefined ? null : centavos(String(j.capital_social)), socios: JSON.stringify(socios),
  };
}

/** null = CNPJ não encontrado na base. */
export async function empresaPorCnpj(cnpj: string, http?: OpcoesHttp): Promise<EmpresaC | null> {
  if (!/^\d{14}$/.test(cnpj)) throw new Error('CNPJ inválido');
  const j = await lerJson<Record<string, any>>(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { pausaMs: 700, ...http });
  return j ? lerEmpresa(j, cnpj) : null;
}
