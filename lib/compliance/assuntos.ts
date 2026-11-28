// Os assuntos do termômetro: textos em linguagem simples e a ação proposta.
// Aqui não há número nenhum: valores vêm dos cálculos; a secretaria responsável é cadastrada pelo controlador.

export type Assunto = 'meta_fiscal' | 'creditos' | 'educacao' | 'saude' | 'fundeb' | 'pessoal' | 'camara' | 'divida' | 'caixa';

export interface TextoAssunto {
  nome: string;          // nome por extenso
  sigla: string;         // aparece pequena ao lado
  curto: string;         // usado na frase do alto ("Educação está com folga")
  naFrase: string;       // quando é um risco ("a meta fiscal abaixo do previsto")
  titulo: string;        // título do cartão de risco
  tribunal: string;      // "O que o Tribunal pode apontar: ..."
  fazer: string;         // quadro "O QUE FAZER"
  base: string;
}

export const ASSUNTOS: Record<Assunto, TextoAssunto> = {
  meta_fiscal: {
    nome: 'Meta fiscal da lei de diretrizes', sigla: 'resultado primário · LDO', curto: 'a meta fiscal',
    naFrase: 'a meta fiscal abaixo do previsto',
    titulo: 'A meta fiscal do ano está abaixo do previsto',
    tribunal: 'resultado abaixo da meta da lei de diretrizes sem limitação de empenho nem revisão da meta.',
    fazer: 'Explicar a diferença e dizer se haverá limitação de empenho ou mudança da meta na lei de diretrizes.',
    base: 'LRF, art. 4º, §1º, e art. 9º',
  },
  creditos: {
    nome: 'Créditos adicionais sem cobertura identificada', sigla: '', curto: 'a cobertura dos créditos adicionais',
    naFrase: 'créditos adicionais sem cobertura identificada',
    titulo: 'Parte do aumento do orçamento está sem cobertura identificada',
    tribunal: 'crédito adicional aberto sem recurso que o cubra.',
    fazer: 'Enviar a relação dos decretos de crédito adicional do ano, com o valor e a fonte de cobertura de cada um.',
    base: 'CF, art. 167, V; Lei 4.320/1964, art. 43, §1º',
  },
  educacao: {
    nome: 'Educação', sigla: 'MDE', curto: 'Educação', naFrase: 'a aplicação em Educação abaixo do mínimo',
    titulo: 'Educação: aplicação em relação ao mínimo da lei',
    tribunal: 'não aplicação do mínimo em Educação no ano.',
    fazer: 'Apresentar o plano para aplicar o mínimo até 31/12, com valores e datas.',
    base: 'CF, art. 212',
  },
  saude: {
    nome: 'Saúde', sigla: 'ASPS', curto: 'Saúde', naFrase: 'a aplicação em Saúde abaixo do mínimo',
    titulo: 'Saúde: aplicação em relação ao mínimo da lei',
    tribunal: 'não aplicação do mínimo em Saúde no ano.',
    fazer: 'Apresentar o plano para aplicar o mínimo até 31/12, com valores e datas.',
    base: 'CF, art. 198; LC 141/2012, art. 7º',
  },
  fundeb: {
    nome: 'FUNDEB nos salários', sigla: 'FUNDEB', curto: 'o FUNDEB nos salários', naFrase: 'o FUNDEB nos salários abaixo do mínimo',
    titulo: 'FUNDEB: parte usada em salários dos profissionais da educação',
    tribunal: 'não aplicação do mínimo do FUNDEB na remuneração dos profissionais da educação.',
    fazer: 'Mostrar a projeção do ano e como o mínimo será cumprido.',
    base: 'Lei 14.113/2020, art. 26',
  },
  pessoal: {
    nome: 'Folha de pessoal do Executivo', sigla: '% da receita líquida · RCL', curto: 'a folha de pessoal',
    naFrase: 'a folha de pessoal acima da faixa segura',
    titulo: 'Folha de pessoal perto ou acima dos limites da lei',
    tribunal: 'despesa com pessoal acima dos limites e atos vedados nessa faixa.',
    fazer: 'Mostrar a projeção da folha e suspender o que a lei veda na faixa atual, com parecer do jurídico.',
    base: 'LRF, arts. 20, 22, 23 e 59',
  },
  camara: {
    nome: 'Repasse à Câmara', sigla: '% do teto do art. 29-A', curto: 'o repasse à Câmara',
    naFrase: 'o gasto da Câmara perto ou acima do teto',
    titulo: 'Gasto da Câmara em relação ao teto',
    tribunal: 'repasse à Câmara acima do teto constitucional.',
    fazer: 'Conferir a base de cálculo e os repasses do ano com a contabilidade e o jurídico antes do próximo dia 20.',
    base: 'CF, art. 29-A',
  },
  divida: {
    nome: 'Dívida consolidada líquida', sigla: '% da receita líquida · RCL', curto: 'a dívida',
    naFrase: 'a dívida perto ou acima do limite',
    titulo: 'Dívida perto ou acima do limite',
    tribunal: 'dívida acima do alerta ou do limite fixado pelo Senado.',
    fazer: 'Explicar a evolução da dívida e o plano para voltar à faixa segura.',
    base: 'Resolução do Senado 40/2001; LRF, art. 59, §1º, III',
  },
  caixa: {
    nome: 'Pagou mais do que arrecadou', sigla: '', curto: 'o caixa do ano',
    naFrase: 'o pagamento maior do que a arrecadação sem caixa comprovado por fonte',
    titulo: 'O Município pagou mais do que arrecadou no ano',
    tribunal: 'desequilíbrio das contas, se não houver caixa de anos anteriores, por fonte de recurso, que cubra a diferença.',
    fazer: 'Mostrar o saldo em caixa por fonte (no fim do ano anterior e hoje) que cobre a diferença, separando o recurso vinculado.',
    base: 'LRF, art. 1º, §1º, e art. 9º',
  },
};

export const LISTA_ASSUNTOS = Object.keys(ASSUNTOS) as Assunto[];
/** chave do parâmetro que guarda o código da secretaria que responde pelo assunto */
export const chaveSecretaria = (a: Assunto) => `secretaria_${a}`;

/** Regras que tratam do mesmo assunto de um cartão: quando o assunto já está na lista, o apontamento não é repetido. */
export const REGRA_DO_ASSUNTO: Record<string, Assunto[]> = {
  F1: ['pessoal'], F2: ['meta_fiscal'], F3: ['divida'], F4: ['educacao', 'saude', 'fundeb'], E3: ['caixa'], E6: ['creditos'], A29: ['camara'],
};

/** Perfis cujas cobranças aparecem em "Cobranças em andamento" e que usam o menu enxuto. */
export const PERFIS_GABINETE = ['prefeito', 'vice_prefeito', 'assessor_governanca'];
