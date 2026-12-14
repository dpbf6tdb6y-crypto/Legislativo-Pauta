// Tabelas auxiliares do SEGOV (Configurações > Tabelas auxiliares).
// Todas começam VAZIAS: nenhum valor vem do SAPL nem de outra fonte; a Câmara cadastra o que quiser.
// Ficam em ConfigOpcao, com o campo `tipo` começando por "aux_".

export type CodigoOpcao = { valor: string; rotulo: string }
export type TabelaAuxiliar = {
  tipo: string
  rotulo: string
  ajuda: string
  /** rótulo do campo "código"; sem isso o campo não aparece */
  codigoRotulo?: string
  /** quando existe, o código só aceita um destes valores (vira lista de escolha) */
  codigoOpcoes?: CodigoOpcao[]
  /** rótulo do segundo texto; sem isso o campo não aparece */
  descricao2Rotulo?: string
}

export const TABELAS_AUXILIARES: TabelaAuxiliar[] = [
  { tipo: 'aux_tipo_comissao', rotulo: 'Tipos de comissão', ajuda: 'Ex.: permanente, especial, de inquérito.', codigoRotulo: 'Sigla' },
  { tipo: 'aux_cargo_mesa', rotulo: 'Cargos da Mesa', ajuda: 'Cargos da Mesa Diretora, em ordem de precedência.' },
  { tipo: 'aux_tipo_autor', rotulo: 'Tipos de autor', ajuda: 'Para autoria que não é de vereador (Executivo, comissão, iniciativa popular, órgão).' },
  { tipo: 'aux_orgao', rotulo: 'Órgãos da Câmara', ajuda: 'Setores e órgãos por onde a matéria passa.', codigoRotulo: 'Sigla' },
  { tipo: 'aux_assunto_materia', rotulo: 'Assuntos de matéria', ajuda: 'Assuntos para classificar proposições.' },
  { tipo: 'aux_tipo_documento', rotulo: 'Tipos de documento', ajuda: 'Tipo do PDF anexado à proposição (parecer, ofício, mensagem…).' },
  { tipo: 'aux_fim_relatoria', rotulo: 'Motivos de fim de relatoria', ajuda: 'Motivo ao encerrar a relatoria de uma proposição.' },
  { tipo: 'aux_tipo_expediente', rotulo: 'Tipos de expediente', ajuda: 'Itens do expediente da sessão (abertura, ata, correspondências…).' },
  {
    tipo: 'aux_resultado_votacao', rotulo: 'Resultados de votação', ajuda: 'Resultado possível de uma votação, com o quórum no nome. "Conta como" diz se aprova ou reprova o item.',
    codigoRotulo: 'Conta como', codigoOpcoes: [{ valor: 'aprovado', rotulo: 'Aprovado' }, { valor: 'reprovado', rotulo: 'Reprovado' }],
  },
  { tipo: 'aux_motivo_retirada', rotulo: 'Motivos de retirada de pauta', ajuda: 'Motivo ao retirar uma matéria da pauta.' },
  { tipo: 'aux_tipo_justificativa', rotulo: 'Tipos de justificativa de ausência', ajuda: 'Motivo da falta justificada de um vereador.' },
  { tipo: 'aux_tipo_norma', rotulo: 'Tipos de norma jurídica', ajuda: 'Lei, decreto legislativo, resolução… Enquanto estiver vazia, o sistema usa os tipos de sempre.', codigoRotulo: 'Sigla' },
  {
    tipo: 'aux_vinculo_norma', rotulo: 'Vínculos entre normas', ajuda: 'Como uma norma se relaciona com outra (altera, revoga…). O nome é a forma ativa e o segundo texto, a passiva.',
    codigoRotulo: 'Sigla', descricao2Rotulo: 'Forma passiva (ex.: "Alterada pela")',
  },
  { tipo: 'aux_assunto_norma', rotulo: 'Assuntos de norma', ajuda: 'Assuntos para classificar normas jurídicas.' },
  { tipo: 'aux_tipo_audiencia', rotulo: 'Tipos de audiência pública', ajuda: 'Audiência pública, plebiscito, referendo…' },
]

export const tabelaAuxiliar = (tipo: string) => TABELAS_AUXILIARES.find(t => t.tipo === tipo)
export const ehTabelaAuxiliar = (tipo: string) => !!tabelaAuxiliar(tipo)

/** Confere os campos de uma opção de tabela auxiliar. Devolve a mensagem de erro, ou null se está certo. */
export function validarOpcaoAuxiliar(tipo: string, dados: { nome?: unknown; codigo?: unknown; descricao2?: unknown }): string | null {
  const t = tabelaAuxiliar(tipo)
  if (!t) return 'Tabela desconhecida'
  const nome = typeof dados.nome === 'string' ? dados.nome.trim() : ''
  if (!nome) return 'Informe o nome'
  if (nome.length > 200) return 'Nome muito longo (máximo 200 letras)'
  const codigo = dados.codigo == null || dados.codigo === '' ? null : String(dados.codigo).trim()
  if (codigo) {
    if (!t.codigoRotulo) return 'Esta tabela não usa código'
    if (t.codigoOpcoes && !t.codigoOpcoes.some(o => o.valor === codigo)) return `${t.codigoRotulo}: valor inválido`
    if (codigo.length > 40) return 'Código muito longo (máximo 40 letras)'
  }
  const d2 = dados.descricao2 == null || dados.descricao2 === '' ? null : String(dados.descricao2).trim()
  if (d2) {
    if (!t.descricao2Rotulo) return 'Esta tabela não usa o segundo texto'
    if (d2.length > 200) return 'Segundo texto muito longo (máximo 200 letras)'
  }
  return null
}
