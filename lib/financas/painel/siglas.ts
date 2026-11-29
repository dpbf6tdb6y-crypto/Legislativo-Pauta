// Sigla ou nome curto de cada conta de receita, para a tabela "Todas as contas". É só um rótulo de leitura:
// o nome oficial continua sendo o do portal. Conta que não se encaixa em nenhuma regra devolve null, e a tela
// mostra o nome completo. Os rótulos aguardam a conferência da Contabilidade.

const limpo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();

// A ordem importa: a primeira regra que casar vale. Textos sem acento e em maiúsculas.
const REGRAS: [RegExp, string][] = [
  // transferências e deduções que citam um imposto no nome vêm antes dos impostos
  [/COMPENSACAO FINANCEIRA.*(MINERA|CFEM)/, 'CFEM'],
  [/COMPENSACAO FINANCEIRA D/, 'Comp. financeira'],
  [/FUNDO ESPECIAL DO PETROLEO/, 'FEP'],
  [/FUNDO DE PARTICIPACAO DOS MUNICIPIOS.*EXTRAORDINARIA/, 'FPM · extra'],
  [/FUNDO DE PARTICIPACAO DOS MUNICIPIOS/, 'FPM'],
  [/FUNDEB DESTINADOS A CRIACAO DE MATRICULAS/, 'FUNDEB · tempo integral'],
  [/^TRANSFERENCIAS DE RECURSOS DO FUNDO DE MANUTENCAO E DESENVOLVIMENTO DA EDUCACAO BASICA|^TRANSF.*DE RECURSOS DO FUNDEB/, 'FUNDEB'],
  [/BLOCO DE MANUTENCAO.*ATENCAO P/, 'SUS · atenção primária'],
  [/BLOCO DE MANUTENCAO.*ATENCAO E/, 'SUS · atenção especializada'],
  [/BLOCO DE MANUTENCAO.*VIGILANC/, 'SUS · vigilância'],
  [/BLOCO DE MANUTENCAO.*ASSISTENC/, 'SUS · assistência'],
  [/BLOCO DE MANUTENCAO.*GESTAO/, 'SUS · gestão'],
  [/SISTEMA UNICO DE SAUDE/, 'SUS'],
  [/ASSISTENCIA SOCIAL.*FNAS|FUNDO NACIONAL DE ASSISTENCIA SOCIAL/, 'FNAS'],
  [/ALIMENTACAO ESCOLAR|PNAE/, 'PNAE'],
  [/TRANSPORTE DO ESCOLAR|PNATE/, 'PNATE'],
  [/REMUNERACAO DE DEPOSITOS BANCARIOS.*SALARIO EDUCACAO/, 'Rendimentos · sal.-educação'],
  [/REMUNERACAO DE DEPOSITOS BANCARIOS.*GERAL/, 'Rendimentos · geral'],
  [/REMUNERACAO DE DEPOSITOS BANCARIOS/, 'Rendimentos'],
  [/SALARIO.EDUCACAO/, 'Salário-educação'],
  [/ALDIR BLANC/, 'Aldir Blanc'],
  [/LEI COMPLEMENTAR N. ?176/, 'LC 176/2020'],
  // impostos e contribuições
  [/QUALQUER NATUREZA|ISSQN/, 'ISSQN'],
  [/INTER VIVOS|\bITBI\b/, 'ITBI'],
  [/PREDIAL E TERRITORIAL URBANA/, 'IPTU'],
  [/TERRITORIAL RURAL/, 'ITR'],
  [/RENDA.*RETIDO NA FONTE.*TRABALHO/, 'IRRF · trabalho'],
  [/RENDA.*RETIDO NA FONTE.*OUTROS/, 'IRRF · outros'],
  [/COTA.PARTE (DO )?ICMS/, 'ICMS'],
  [/\bIPVA\b/, 'IPVA'],
  [/COTA.PARTE (DO )?IPI\b/, 'IPI'],
  [/INTERVENCAO NO DOMINIO ECONOMICO/, 'CIDE'],
  [/ILUMINACAO PUBLICA/, 'COSIP (iluminação)'],
  // taxas
  [/LIMPEZA PUBLICA/, 'Taxa de lixo'],
  [/CEMITERIOS/, 'Taxa de cemitério'],
  [/FISCALIZACAO DE FUNCIONAMENTO/, 'TFF'],
  [/VIGILANCIA SANITARIA/, 'Taxa sanitária'],
  [/FISCALIZACAO AMBIENTAL/, 'Taxa ambiental'],
  [/TAXAS DE INSPECAO/, 'Taxas de fiscalização'],
  [/OUTRAS TAXAS/, 'Outras taxas'],
  // demais
  [/OPERACIONALIZACAO DE PAGAMENTOS/, 'Cessão de pagamentos'],
  [/OUTRAS TRANSFERENCIAS DE INSTITUICOES PRIVADAS/, 'Transf. · instituições privadas'],
  [/OUTRAS TRANSFERENCIAS DE PESSOAS FISICAS/, 'Transf. · pessoas físicas'],
  [/OUTRAS TRANSFERENCIAS DE RECURSOS DOS ESTADOS/, 'Outras transf. · Estado'],
  [/MULTAS ADMINISTRATIVAS POR DANOS AMBIENTAIS/, 'Multas ambientais'],
  [/MULTAS PREVISTAS EM LEGISLACAO/, 'Multas (leis específicas)'],
  [/INDENIZACOES POR DANOS/, 'Indenizações'],
  [/SUCUMBENCIA/, 'Sucumbência'],
  [/OUTRAS RESTITUICOES/, 'Outras restituições'],
  [/NAO ARRECADADAS E NAO PROJETADAS/, 'Outras receitas'],
  [/TRANSPORTE DE PASSAGEIROS/, 'Serviço de transporte'],
  [/INSCRICAO EM CONCURSOS/, 'Inscrição em concursos'],
  [/OUTROS SERVICOS/, 'Outros serviços'],
  [/ALIENACAO DE BENS MOVEIS/, 'Venda de bens móveis'],
  [/ALIENACAO DE BENS IMOVEIS/, 'Venda de bens imóveis'],
];

/** 8º dígito do código (sem o 9 das deduções): 1 principal, 2 multas e juros, 3 dívida ativa, 4 multas da dívida ativa. */
const TIPO: Record<string, string> = { '2': 'multas e juros', '3': 'dívida ativa', '4': 'dív. ativa, multas' };

export function siglaDaConta(cod: string, nome: string): string | null {
  const deducao = cod.length === 11 && cod.startsWith('9');
  let n = limpo(nome), antes = '';
  if (deducao) {
    // o que a linha faz com o valor vai na frente: dedução, restituição ou compensação
    const m = n.match(/^(DEDUCAO FUNDEB|DEDUCOES?|RESTITUICOES|RESTITUICAO|RETIFICACOES|COMPENSACOES|COMPENSACAO)( DE| DA| DO)? (.*)$/);
    if (m) {
      antes = m[1] === 'DEDUCAO FUNDEB' ? 'Ded. FUNDEB · ' : m[1].startsWith('DEDUC') ? 'Dedução · ' : m[1].startsWith('COMPENS') ? 'Compensação · ' : 'Restituição · ';
      n = m[3];
    }
  }
  const regra = REGRAS.find(([re]) => re.test(n));
  if (!regra) return null;
  const tipo = TIPO[(deducao ? cod.slice(1) : cod)[7]];
  return `${antes}${regra[1]}${tipo ? ` · ${tipo}` : ''}`;
}

/** Rótulos da lista inteira. Se duas contas ficarem com o mesmo, cada uma leva o fim do código para não confundir. */
export function siglasDasContas(contas: { cod: string; nome: string }[]): (string | null)[] {
  const base = contas.map((c) => siglaDaConta(c.cod, c.nome));
  const vezes = new Map<string, number>();
  for (const s of base) if (s) vezes.set(s, (vezes.get(s) ?? 0) + 1);
  return base.map((s, i) => (s && vezes.get(s)! > 1 ? `${s} (…${contas[i].cod.slice(-5)})` : s));
}
