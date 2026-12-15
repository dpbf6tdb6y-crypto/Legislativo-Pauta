'use client'
import { useEffect, useState, useMemo } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { useToast } from '@/contexts/toast'
import { useTopbar } from '@/contexts/topbar'
import { buscarVereadorPorNome, splitAutoresTexto } from '@/lib/vereador-match'
import { derivarStatusSegov } from '@/lib/segov-status'
import { chavesDoConjunto } from '@/lib/fluxo-conjunto'
import RegimePrazo from '../../_components/RegimePrazo'
import AutoriaRelatoria from '../../_components/AutoriaRelatoria'
import AnexosAnexadas from '../../_components/AnexosAnexadas'
import AssuntoSegov from '../../_components/AssuntoSegov'
import AcompanhamentoNorma from '../../_components/AcompanhamentoNorma'

const TIPOS = ['PL', 'PLC', 'PDL', 'RES', 'PELO']
const STATUS_LIST = ['Aguardando', 'Em análise', 'Aprovado', 'Sancionado', 'Promulgado', 'Rejeitado', 'Arquivado', 'Retirado']
// Mesma paleta da lista de Proposições — usada no resumo compacto da barra
// fixa do topo desta tela.
const STATUS_COR: Record<string, string> = {
  'Aguardando':   'bg-yellow-100 text-yellow-800',
  'Em análise':   'bg-blue-100 text-blue-800',
  'Aprovado':     'bg-green-100 text-green-800',
  'Sancionado':   'bg-cyan-100 text-cyan-800',
  'Promulgado':   'bg-emerald-100 text-emerald-800',
  'Rejeitado':    'bg-red-100 text-red-800',
  'Arquivado':    'bg-gray-100 text-gray-700',
  'Retirado':     'bg-orange-100 text-orange-800',
}

type Autor = { id?: string; nome: string; isPE: boolean; ativo?: boolean }

type StepData = {
  comissoes?: string[] // só no Parecer Conjunto: quais comissões fizeram parte
  comissaoId?: string
  comissaoNome?: string
  nome1?: string
  nome2?: string
  nome3?: string
  autores?: string[]
  autoresComissoes?: string[]
  data?: string
  resultado?: string
}
type StepState = { done: boolean; doneAt?: string; data?: StepData }
type FluxoState = Record<string, StepState>
type StepTipo = 'simples' | 'comissao' | 'comissao3nomes' | 'nome1' | 'data' | 'resultado' | 'sancao'
type StepDef = { key: string; label: string; labelCurto: string; tipo: StepTipo }

const FLUXO_DEF: StepDef[] = [
  { key: 'protocolado',        label: 'Protocolado',                    labelCurto: 'Prot.',      tipo: 'simples' },
  { key: 'pautado',            label: 'Pautado',                        labelCurto: 'Pautado',    tipo: 'data' },
  { key: 'retiradoPauta',      label: 'Retirado de Pauta',              labelCurto: 'Retirado',   tipo: 'nome1' },
  // Uma proposição pode ser pautada e retirada várias vezes seguidas — em
  // vez de uma lista dinâmica (exigiria reescrever fileiras/reposição por
  // data pra um "N" variável), 5 ciclos fixos, no mesmo padrão já usado
  // pra 1ª/2ª Votação. A tela só revela o próximo ciclo depois que o
  // anterior for marcado (ver quad2Grupos), então continua parecendo um
  // único par de campos pra quem nunca precisou de mais de um.
  // labelCurto sem o ordinal de propósito — no fluxo repete "Pautado"/
  // "Retirado" igual ao 1º ciclo (o "(2ª vez)" só ajuda a achar o campo
  // certo na lista de edição, ver label completo abaixo).
  { key: 'pautado2',           label: 'Pautado (2ª vez)',               labelCurto: 'Pautado',    tipo: 'data' },
  { key: 'retiradoPauta2',     label: 'Retirado de Pauta (2ª vez)',     labelCurto: 'Retirado',   tipo: 'nome1' },
  { key: 'pautado3',           label: 'Pautado (3ª vez)',               labelCurto: 'Pautado',    tipo: 'data' },
  { key: 'retiradoPauta3',     label: 'Retirado de Pauta (3ª vez)',     labelCurto: 'Retirado',   tipo: 'nome1' },
  { key: 'pautado4',           label: 'Pautado (4ª vez)',               labelCurto: 'Pautado',    tipo: 'data' },
  { key: 'retiradoPauta4',     label: 'Retirado de Pauta (4ª vez)',     labelCurto: 'Retirado',   tipo: 'nome1' },
  { key: 'pautado5',           label: 'Pautado (5ª vez)',               labelCurto: 'Pautado',    tipo: 'data' },
  { key: 'retiradoPauta5',     label: 'Retirado de Pauta (5ª vez)',     labelCurto: 'Retirado',   tipo: 'nome1' },
  { key: 'comissao1',          label: 'Comissão 1',                     labelCurto: 'Com. 1',     tipo: 'comissao' },
  { key: 'comissao2',          label: 'Comissão 2',                     labelCurto: 'Com. 2',     tipo: 'comissao' },
  { key: 'comissao3',          label: 'Comissão 3',                     labelCurto: 'Com. 3',     tipo: 'comissao' },
  { key: 'comissaoEspecial',   label: 'Comissão Especial',              labelCurto: 'C. Esp.',    tipo: 'comissao3nomes' },
  { key: 'comissaoConjunta',   label: 'Comissão Conjunta',              labelCurto: 'C. Conj.',   tipo: 'nome1' },
  { key: 'dispensaParecer',    label: 'Dispensa de Parecer',            labelCurto: 'D. Par.',    tipo: 'nome1' },
  { key: 'dispensaIntersticio',label: 'Dispensa de Interstício',        labelCurto: 'D. Int.',    tipo: 'nome1' },
  { key: 'pedidoVista',        label: 'Pedido de Vista',                labelCurto: 'P. Vista',   tipo: 'nome1' },
  { key: 'pedidoAdiamento',    label: 'Pedido de Adiamento de Votação', labelCurto: 'P. Adj.',    tipo: 'nome1' },
  { key: 'emenda',             label: 'Emenda(s)',                      labelCurto: 'Emenda',     tipo: 'resultado' },
  { key: 'emendaVotacao1',     label: '1ª Votação da Emenda',           labelCurto: '1º V.Emd.',  tipo: 'resultado' },
  { key: 'emendaVotacao2',     label: '2ª Votação da Emenda',           labelCurto: '2º V.Emd.',  tipo: 'resultado' },
  { key: 'emendaResultado',    label: 'Resultado da Emenda',            labelCurto: 'Res. Emd.',  tipo: 'resultado' },
  { key: 'votacao1',           label: '1ª Votação do Projeto de Lei',   labelCurto: '1ª Vot.',    tipo: 'resultado' },
  { key: 'votacao2',           label: '2ª Votação do Projeto de Lei',   labelCurto: '2ª Vot.',    tipo: 'resultado' },
  { key: 'resultadoFinal',     label: 'Resultado Final do Projeto',     labelCurto: 'Resultado',  tipo: 'resultado' },
  { key: 'sancaoVeto',         label: 'Sanção / Veto',                  labelCurto: 'Sanção/Veto',tipo: 'sancao' },
  { key: 'vetoManutencao',     label: 'Votação de Manutenção do Veto',  labelCurto: 'V. Veto',    tipo: 'resultado' },
  { key: 'promulgacao',        label: 'Promulgação',                    labelCurto: 'Promul.',    tipo: 'sancao' },
]

const NEGATIVOS = new Set(['reprovado', 'vetado'])
const CHAVES_COMISSAO = ['comissao1', 'comissao2', 'comissao3']
// Etapas em que a cor da bolinha no fluxograma já é o próprio veredito
// (verde = aprovado, vermelho = reprovado — ver graficoCor), então a
// etiqueta de texto embaixo do nó fica redundante.
const PILL_RESULTADO_OCULTA = new Set([...CHAVES_COMISSAO, 'comissaoEspecial', 'resultadoFinal'])
const OPCOES_POR_CHAVE: Record<string, { valores: [string, string]; labels: [string, string] }> = {
  sancaoVeto: { valores: ['sancionado', 'vetado'], labels: ['Sancionado', 'Vetado'] },
  vetoManutencao: { valores: ['aprovado', 'reprovado'], labels: ['Manter Veto', 'Derrubar Veto'] },
  promulgacao: { valores: ['promulgado', 'vetado'], labels: ['Promulgado', 'Vetado'] },
}
/** Etapas tipo 'sancao' cujo resultado costuma só ser sabido depois de
 * marcadas (igual comissão) — Sanção/Veto e Promulgação são escolhidas como
 * caminho primeiro, e o resultado é preenchido quando sai a decisão. */
const CHAVES_SANCAO = ['sancaoVeto', 'promulgacao']
/** Etapas que podem acontecer a qualquer momento da tramitação — reposiciona
 * pela DATA real delas em vez da ordem fixa do array, pra aparecer no fluxo
 * exatamente onde aconteceram. Dispensa de Interstício, por exemplo, pode
 * valer só pra pular o intervalo antes da 2ª Votação — nesse caso aparece
 * logo antes dela, não lá atrás perto das comissões. Não inclui Comissões
 * nem Votação/Emenda: a ordem dessas é regra do processo legislativo, não
 * coincidência de data, e mexer nelas quebraria o colchete do "Parecer
 * Conjunto" (que assume Com. 1/2/3 sempre juntas). */
const CHAVES_REPOSICIONAR_POR_DATA = [
  'retiradoPauta', 'pautado2', 'retiradoPauta2', 'pautado3', 'retiradoPauta3',
  'pautado4', 'retiradoPauta4', 'pautado5', 'retiradoPauta5',
  'dispensaIntersticio', 'dispensaParecer', 'pedidoVista', 'pedidoAdiamento',
]
/** Etapas em que dá pra informar o(s) vereador(es) que propuseram — hoje só
 * Emenda(s), que pode ter um autor só ou vários. */
const CHAVES_COM_AUTORES = new Set(['emenda'])
/** Etapas tipo 'nome1' em que o Poder Executivo também pode ser quem pediu —
 * Retirado de Pauta pode partir do prefeito/vice, não só de um vereador.
 * As demais (Comissão Conjunta, Dispensa de Interstício, Pedido de Vista/
 * Adiamento) continuam só com vereadores. */
const CHAVES_NOME1_COM_EXECUTIVO = new Set(['retiradoPauta', 'retiradoPauta2', 'retiradoPauta3', 'retiradoPauta4', 'retiradoPauta5'])
/** "SIGLA — Nome completo da comissão" quando ambos existem, pra não perder
 * a referência de qual comissão é quando só a sigla aparecia. */
function nomeComissao(com: any): string | undefined {
  if (!com) return undefined
  return com.sigla && com.nome ? `${com.sigla} — ${com.nome}` : (com.sigla || com.nome)
}
function getOpcoes(key: string) {
  return OPCOES_POR_CHAVE[key] || { valores: ['aprovado', 'reprovado'] as [string, string], labels: ['Aprovado', 'Reprovado'] as [string, string] }
}
function labelResultado(key: string, valor?: string) {
  if (!valor) return ''
  const { valores, labels } = getOpcoes(key)
  const i = valores.indexOf(valor)
  return i >= 0 ? labels[i] : valor
}

function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0]
}

function formatNumero(n: string) {
  return n.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

function fmtData(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR')
}

export default function EditarSeggovPage() {
  const router = useRouter()
  const toast = useToast()
  const { setHideAtualizar } = useTopbar()
  const { id } = useParams<{ id: string }>()

  // A barra fixa desta tela já tem seu próprio botão Atualizar — some com o
  // do cabeçalho global enquanto essa página está aberta, pra não duplicar.
  useEffect(() => {
    setHideAtualizar(true)
    return () => setHideAtualizar(false)
  }, [setHideAtualizar])
  const [vereadores, setVereadores] = useState<any[]>([])
  const [pessoasExecutivo, setPessoasExecutivo] = useState<any[]>([])
  const [comissoes, setComissoes] = useState<any[]>([])
  const [salvando, setSalvando] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<string>('')
  const [form, setForm] = useState({
    numero: '', ano: String(new Date().getFullYear()), tipo: 'PL',
    ementa: '', status: 'Aguardando', dataEnvio: '',
    observacao: '', parecerComissao: '', proxComissao: '',
    regimeTramitacao: 'ordinaria', prazoInicio: '', prazoDias: '',
  })
  const [autores, setAutores] = useState<Autor[]>([])
  const [fluxo, setFluxo] = useState<FluxoState>({})
  const [pending, setPendingState] = useState<Record<string, StepData>>({})
  // Etapa selecionada em cada um dos 3 quadrantes de preenchimento (lista +
  // painel de edição). null = segue a seleção automática (primeira etapa
  // ainda não marcada do quadrante); um valor aqui é porque o usuário clicou
  // manualmente em algum item da lista.
  const [selManual1, setSelManual1] = useState<string | null>(null)
  const [selManual2, setSelManual2] = useState<string | null>(null)
  const [selManual3, setSelManual3] = useState<string | null>(null)
  const [selManual4, setSelManual4] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      fetch('/api/vereadores?poder=legislativo&ativo=false').then(r => r.json()),
      fetch('/api/segov').then(r => r.json()),
      fetch('/api/comissoes').then(r => r.json()),
      fetch('/api/vereadores?poder=executivo&ativo=false').then(r => r.json()),
    ]).then(([vers, todos, coms, execs]) => {
      setVereadores(vers)
      setComissoes(coms)
      setPessoasExecutivo(execs)
      const todosCadastrados = [...vers, ...execs]
      const item = todos.find((i: any) => i.id === id)
      if (item) {
        setUpdatedAt(item.updatedAt || '')
        setForm({
          numero: item.numero,
          ano: String(item.ano),
          tipo: item.tipo,
          ementa: item.ementa,
          status: item.status,
          dataEnvio: item.dataEnvio ? item.dataEnvio.split('T')[0] : '',
          observacao: item.observacao || '',
          parecerComissao: item.parecerComissao || '',
          proxComissao: item.proxComissao || '',
          regimeTramitacao: item.regimeTramitacao || 'ordinaria',
          prazoInicio: item.prazoInicio ? item.prazoInicio.split('T')[0] : '',
          prazoDias: item.prazoDias != null ? String(item.prazoDias) : '',
        })
        if (item.fluxo && typeof item.fluxo === 'object') {
          setFluxo(item.fluxo as FluxoState)
        }
        const lista: Autor[] = []
        if (item.vereadorId) {
          const v = todosCadastrados.find((v: any) => v.id === item.vereadorId)
          if (v) lista.push({ id: v.id, nome: v.nome, isPE: v.poder === 'executivo', ativo: v.ativo })
        }
        splitAutoresTexto(item.autorNome).forEach((nome: string) => {
          // Usa o mesmo casamento da listagem (primeiro nome igual + sobrenome
          // presente). O critério antigo — "qualquer palavra do autor aparece no
          // nome de qualquer vereador" — casava, por exemplo, "Nilton da Cruz
          // Oliveira" com "José Carlos de Oliveira", criando um autor fantasma
          // que voltava a cada recarga mesmo depois de removido e salvo.
          // Tenta achar a pessoa certa (vereador OU prefeito/vice) pelo nome
          // antes de cair no rótulo genérico "Poder Executivo" sem vínculo.
          const v: any = buscarVereadorPorNome(nome, todosCadastrados as any[])
          if (v) {
            if (!lista.some(a => a.id === v.id))
              lista.push({ id: v.id, nome: v.nome, isPE: v.poder === 'executivo', ativo: v.ativo })
            return
          }
          const lower = nome.toLowerCase()
          if (lower.includes('executivo') || lower.includes('prefeitura') || lower.includes('prefeito')) {
            if (!lista.some(a => a.isPE && !a.id)) lista.push({ nome: 'Poder Executivo', isPE: true })
            return
          }
          if (!lista.some(a => a.nome === nome)) {
            lista.push({ nome, isPE: false })
          }
        })
        setAutores(lista)
      }
      setCarregando(false)
    })
  }, [id])

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  function adicionarAutor(valor: string) {
    if (!valor) return
    const v = vereadores.find((v: any) => v.id === valor) || pessoasExecutivo.find((v: any) => v.id === valor)
    if (v && !autores.some(a => a.id === v.id))
      setAutores(prev => [...prev, { id: v.id, nome: v.nome, isPE: v.poder === 'executivo' }])
  }

  function removerAutor(idx: number) {
    setAutores(prev => prev.filter((_, i) => i !== idx))
  }

  function setPendingData(key: string, field: keyof StepData, value: string) {
    setPendingState(prev => ({ ...prev, [key]: { ...(prev[key] || {}), [field]: value } }))
  }

  /** Adiciona/remove um nome da lista de autores de uma etapa ainda não
   * marcada (ex.: Emenda) — pode ter um autor só ou vários. */
  function togglePendingAutor(key: string, nome: string) {
    setPendingState(prev => {
      const atual = prev[key]?.autores || []
      const novo = atual.includes(nome) ? atual.filter(n => n !== nome) : [...atual, nome]
      return { ...prev, [key]: { ...(prev[key] || {}), autores: novo } }
    })
  }

  /** Mesma coisa, mas pra uma etapa já marcada — corrige sem precisar
   * desmarcar (o que perderia a data/resultado já lançados). */
  function alterarAutores(key: string, nome: string) {
    setFluxo(prev => {
      if (!prev[key]) return prev
      const atual = prev[key].data?.autores || []
      const novo = atual.includes(nome) ? atual.filter(n => n !== nome) : [...atual, nome]
      return { ...prev, [key]: { ...prev[key], data: { ...(prev[key].data || {}), autores: novo } } }
    })
  }

  /** Mesma coisa que os dois acima, só que pra comissões proponentes de
   * emenda — campo separado (autoresComissoes) de vereadores (autores),
   * porque uma emenda pode ter vindo de uma comissão em vez de um vereador. */
  function togglePendingAutorComissao(key: string, nomeComissao: string) {
    setPendingState(prev => {
      const atual = prev[key]?.autoresComissoes || []
      const novo = atual.includes(nomeComissao) ? atual.filter(n => n !== nomeComissao) : [...atual, nomeComissao]
      return { ...prev, [key]: { ...(prev[key] || {}), autoresComissoes: novo } }
    })
  }
  /** Parecer Conjunto de só algumas comissões: marca/desmarca quais delas fizeram parte. */
  function alternarComissaoDoConjunto(chaveComissao: string) {
    setFluxo(prev => {
      const conj = prev['comissaoConjunta']
      if (!conj) return prev
      const marcadas = ['comissao1', 'comissao2', 'comissao3'].filter(k => prev[k]?.done)
      const atual = Array.isArray(conj.data?.comissoes) ? conj.data!.comissoes! : marcadas
      const novo = atual.includes(chaveComissao) ? atual.filter(k => k !== chaveComissao) : [...atual, chaveComissao]
      return { ...prev, comissaoConjunta: { ...conj, data: { ...(conj.data || {}), comissoes: novo } } }
    })
  }
  function alterarAutoresComissao(key: string, nomeComissao: string) {
    setFluxo(prev => {
      if (!prev[key]) return prev
      const atual = prev[key].data?.autoresComissoes || []
      const novo = atual.includes(nomeComissao) ? atual.filter(n => n !== nomeComissao) : [...atual, nomeComissao]
      return { ...prev, [key]: { ...prev[key], data: { ...(prev[key].data || {}), autoresComissoes: novo } } }
    })
  }

  function marcar(key: string) {
    const def = FLUXO_DEF.find(d => d.key === key)!
    const p = pending[key] || {}
    let data: StepData = {}
    let doneAt = new Date().toISOString()

    if (def.tipo === 'comissao') {
      if (!p.comissaoId) { toast.error('Selecione uma comissão antes de marcar.'); return }
      // O parecer (Aprovado/Reprovado) normalmente ainda não existe no
      // momento de encaminhar pra comissão — só se sabe na sessão em que ele é
      // lido. Por isso é opcional aqui: se já tiver escolhido no painel da
      // etapa, grava junto; senão, fica em aberto e é informado depois pelo
      // mesmo bloco de resultado, que continua disponível após marcar.
      const com = comissoes.find((c: any) => c.id === p.comissaoId)
      data = { comissaoId: p.comissaoId, comissaoNome: nomeComissao(com), ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'comissao3nomes') {
      data = { nome1: p.nome1 || '', nome2: p.nome2 || '', nome3: p.nome3 || '', ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'nome1') {
      data = { nome1: p.nome1 || '' }
    } else if (def.tipo === 'sancao') {
      // Sanção/Veto e Promulgação: igual comissão, o resultado normalmente só
      // é sabido depois de marcar o caminho (o Executivo/a Mesa ainda vai se
      // manifestar) — marcar aqui só reserva a escolha; se já souber o
      // resultado, grava junto, senão completa depois pelo aviso "Falta o
      // parecer" no próprio card.
      data = { ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'resultado') {
      // Diferente de comissão/sanção, aqui o resultado já é conhecido no
      // momento de marcar (a votação aconteceu naquele dia) — por isso não
      // pode ter um valor padrão silencioso, tem que ser escolhido.
      if (!p.resultado) { toast.error(`Escolha ${getOpcoes(def.key).labels.join(' ou ')} antes de marcar.`); return }
      data = { resultado: p.resultado, ...(p.autores?.length ? { autores: p.autores } : {}), ...(p.autoresComissoes?.length ? { autoresComissoes: p.autoresComissoes } : {}) }
    } else if (def.tipo === 'data') {
      if (!p.data) { toast.error('Selecione a data antes de marcar.'); return }
    }

    // Qualquer etapa aceita data informada — necessário para cadastrar
    // proposições antigas, cujas etapas ocorreram no passado. Sem data
    // informada, vale a de hoje.
    if (p.data) doneAt = p.data + 'T12:00:00.000Z'

    setFluxo(prev => {
      const next = { ...prev, [key]: { done: true, doneAt, data } }
      if (key === 'pautado' && !prev['protocolado']?.done) {
        next['protocolado'] = { done: true, doneAt, data: {} }
      }
      return next
    })
    setPendingState(prev => { const n = { ...prev }; delete n[key]; return n })
  }

  /**
   * Calcula o que uma etapa ainda pendente (campos preenchidos, mas sem
   * clicar em "Marcar") viraria se fosse marcada — usado no Salvar geral pra
   * não perder o que a pessoa digitou. Ao contrário de marcar(), nunca
   * mostra erro nem assume um resultado sozinho: se faltar algo obrigatório,
   * só devolve null (a etapa continua pendente, nada é perdido nem forçado).
   */
  function computarEtapaPendente(key: string): StepState | null {
    const def = FLUXO_DEF.find(d => d.key === key)
    const p = pending[key]
    if (!def || !p) return null

    let data: StepData = {}
    if (def.tipo === 'comissao') {
      if (!p.comissaoId) return null
      const com = comissoes.find((c: any) => c.id === p.comissaoId)
      data = { comissaoId: p.comissaoId, comissaoNome: nomeComissao(com), ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'comissao3nomes') {
      if (!p.nome1 && !p.nome2 && !p.nome3 && !p.data) return null
      data = { nome1: p.nome1 || '', nome2: p.nome2 || '', nome3: p.nome3 || '', ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'nome1') {
      if (!p.nome1) return null
      data = { nome1: p.nome1 }
    } else if (def.tipo === 'sancao') {
      if (!p.resultado && !p.data) return null
      data = { ...(p.resultado ? { resultado: p.resultado } : {}) }
    } else if (def.tipo === 'resultado') {
      // Nunca assume Aprovado/Reprovado sozinho — sem escolha explícita,
      // a etapa continua pendente (não marca, não perde o que já tinha).
      if (!p.resultado) return null
      data = { resultado: p.resultado, ...(p.autores?.length ? { autores: p.autores } : {}), ...(p.autoresComissoes?.length ? { autoresComissoes: p.autoresComissoes } : {}) }
    } else if (def.tipo === 'data') {
      if (!p.data) return null
    } else {
      return null
    }

    const doneAt = p.data ? p.data + 'T12:00:00.000Z' : new Date().toISOString()
    return { done: true, doneAt, data }
  }

  function desmarcar(key: string) {
    setFluxo(prev => { const n = { ...prev }; delete n[key]; return n })
  }

  /** Troca a data de uma etapa já marcada (proposições antigas, correções). */
  function alterarData(key: string, valor: string) {
    if (!valor) return
    setFluxo(prev => prev[key]
      ? { ...prev, [key]: { ...prev[key], doneAt: valor + 'T12:00:00.000Z' } }
      : prev)
  }

  /**
   * Informa (ou corrige) o resultado de uma etapa que já está marcada mas
   * ficou pendente — comissão (Aprovado/Reprovado), Sanção/Veto (Sancionado/
   * Vetado) ou Promulgação (Promulgado/Vetado) — sem precisar desmarcar e
   * marcar de novo, o que perderia a data original.
   */
  function alterarResultado(key: string, resultado: string) {
    setFluxo(prev => prev[key]
      ? { ...prev, [key]: { ...prev[key], data: { ...(prev[key].data || {}), resultado } } }
      : prev)
  }

  const marcados = useMemo(() => {
    const base = FLUXO_DEF
      // Sanção/Veto e Promulgação marcados mas sem resultado ainda são só um
      // caminho reservado (igual comissão sem parecer) — não entram no fluxo
      // como nó normal, viram a bolinha fantasma abaixo até ter resultado.
      .filter(d => fluxo[d.key]?.done && !(d.tipo === 'sancao' && !fluxo[d.key]?.data?.resultado))
      .map(d => ({ ...d, ...(fluxo[d.key] || {}) }))

    // Reposiciona as etapas "livres" (ver CHAVES_REPOSICIONAR_POR_DATA) pela
    // data real, em vez da ordem fixa do array — mesclando-as entre as fixas
    // (que mantêm a ordem original entre si). As livres são ordenadas pela
    // própria data ANTES de mesclar, pra garantir um resultado consistente
    // (mesclar direto na ordem do array — comparando cada uma com a data
    // *antiga* das outras que ainda não foram tratadas — jogava a etapa lá
    // pro final ou de volta pro lugar de origem, dependendo de qual vinha
    // primeiro no array). Em caso de empate (mesma data), a livre entra
    // ANTES da fixa/livre vizinha — ex.: dispensa de interstício no mesmo
    // dia da 2ª votação normalmente foi concedida antes dela acontecer.
    // Exceção: "Retirado de Pauta" no empate entra DEPOIS da vizinha — sem
    // isso, um retirado no mesmo dia do próprio "Pautado" (comum: pauta e
    // retirada no mesmo dia) aparecia antes dele, como se tivesse sido
    // retirado antes de ter sido pautado.
    const fixas = base.filter(m => !CHAVES_REPOSICIONAR_POR_DATA.includes(m.key))
    const livres = base
      .filter(m => CHAVES_REPOSICIONAR_POR_DATA.includes(m.key))
      .sort((a, b) => (a.doneAt || '').localeCompare(b.doneAt || ''))

    // Índice de cada chave no FLUXO_DEF original — usado como desempate
    // quando duas etapas caem na mesma data (ex.: tudo marcado no mesmo dia
    // de uma vez). Sem isso, uma livre empatada com Protocolo/Pautado saltava
    // pra ANTES deles (o findIndex batia logo no primeiro item do array,
    // que por acaso é o mais antigo), em vez de cair depois, no lugar que
    // faz sentido dentro da sequência normal do processo.
    const idxDef = (key: string) => FLUXO_DEF.findIndex(d => d.key === key)
    const resultado = [...fixas]
    livres.forEach(item => {
      const ehRetirada = item.key.startsWith('retiradoPauta')
      let posicao = resultado.findIndex(m => {
        const dM = m.doneAt || '', dItem = item.doneAt || ''
        if (dM !== dItem) return ehRetirada ? dM > dItem : dM >= dItem
        return ehRetirada ? idxDef(m.key) > idxDef(item.key) : idxDef(m.key) >= idxDef(item.key)
      })
      if (posicao === -1) posicao = resultado.length
      resultado.splice(posicao, 0, item)
    })
    return resultado
  }, [fluxo])

  /** Move uma etapa "livre" (ver CHAVES_REPOSICIONAR_POR_DATA) exatamente uma
   * posição pra frente ou pra trás no fluxo, sem precisar calcular uma data
   * manual. Troca ela de lugar com o vizinho e, se não sobrar espaço entre
   * as datas pra refletir a nova ordem (comum: várias etapas marcadas no
   * mesmo dia, com o mesmo horário-fantasma T12:00:00 — não existe um valor
   * "entre" duas datas idênticas), redistribui em passos de 1 minuto a
   * partir dali só o necessário pra abrir espaço. Nunca muda a data de quem
   * já tinha espaço de sobra, e nunca troca a ordem relativa de duas etapas
   * fixas entre si — só empurra o suficiente pra caber a que está sendo
   * movida. Isso não aparece pro usuário, já que a data só é exibida em
   * dia/mês/ano. */
  function moverEtapa(key: string, direcao: 'antes' | 'depois') {
    const idx = marcados.findIndex(m => m.key === key)
    if (idx === -1) return
    const alvo = direcao === 'antes' ? idx - 1 : idx + 1
    if (alvo < 0 || alvo >= marcados.length) return

    const nova = [...marcados]
    ;[nova[idx], nova[alvo]] = [nova[alvo], nova[idx]]

    const atualizacoes: Record<string, string> = {}
    let anteriorMs = nova[0]?.doneAt ? new Date(nova[0].doneAt).getTime() : 0
    for (let i = 1; i < nova.length; i++) {
      const atualMs = nova[i].doneAt ? new Date(nova[i].doneAt as string).getTime() : anteriorMs + 60000
      const novoMs = atualMs > anteriorMs ? atualMs : anteriorMs + 60000
      if (novoMs !== atualMs) atualizacoes[nova[i].key] = new Date(novoMs).toISOString()
      anteriorMs = novoMs
    }
    if (!Object.keys(atualizacoes).length) return

    setFluxo(prev => {
      const next = { ...prev }
      Object.entries(atualizacoes).forEach(([k, doneAt]) => {
        if (next[k]) next[k] = { ...next[k], doneAt }
      })
      return next
    })
  }

  /**
   * Quando o parecer é conjunto, as comissões que o emitiram são mostradas
   * dentro de uma faixa única, sem setas entre elas — enfileirá-las daria a
   * entender que a proposição passou por uma comissão de cada vez, quando na
   * verdade foi um ato só. O nó avulso "C. Conj." sai do gráfico nesse caso,
   * porque a faixa já comunica isso (ele continua marcável no formulário).
   */
  // Depois do Resultado Final aprovado, falta ao Executivo/à Mesa se
  // manifestar. Três estados: (1) nada escolhido ainda → fantasma genérico
  // "Aguard. Sanção"; (2) Sanção/Veto ou Promulgação já escolhida como
  // caminho mas sem resultado → fantasma específico daquela etapa; (3) com
  // resultado → vira nó normal (colorido) no fluxo, não precisa de fantasma.
  const chaveSancaoIncompleta = CHAVES_SANCAO.find(k => fluxo[k]?.done && !fluxo[k]?.data?.resultado)
  const labelFantasmaSancao = chaveSancaoIncompleta
    ? FLUXO_DEF.find(d => d.key === chaveSancaoIncompleta)!.labelCurto
    : 'Sanção'
  const aguardandoSancao =
    fluxo['resultadoFinal']?.done &&
    fluxo['resultadoFinal']?.data?.resultado === 'aprovado' &&
    (!!chaveSancaoIncompleta || (!fluxo['sancaoVeto']?.done && !fluxo['promulgacao']?.done))

  const segmentos = useMemo(() => {
    type No = typeof marcados[number]
    const chavesGrupo = chavesDoConjunto(fluxo)
    const doGrupo = marcados.filter(m => chavesGrupo.includes(m.key))
    const agrupar = doGrupo.length >= 2

    const out: ({ tipo: 'no'; step: No } | { tipo: 'grupo'; steps: No[] } | { tipo: 'fantasma'; label: string })[] = []
    let grupoInserido = false
    marcados.forEach(step => {
      if (agrupar && chavesGrupo.includes(step.key)) {
        if (!grupoInserido) { out.push({ tipo: 'grupo', steps: doGrupo }); grupoInserido = true }
        return
      }
      if (agrupar && step.key === 'comissaoConjunta') return
      out.push({ tipo: 'no', step })
    })
    if (aguardandoSancao) out.push({ tipo: 'fantasma', label: labelFantasmaSancao })
    return out
  }, [marcados, fluxo, aguardandoSancao, labelFantasmaSancao])

  const ultimaChaveMarcada = marcados.length ? marcados[marcados.length - 1].key : null

  // Fluxo "detalhado": agrupa as etapas por fase do processo (com legenda em
  // texto completo) em vez de uma fileira só com abreviações — pedido do
  // usuário pra quem não conhece o sistema entender o que está vendo. Cada
  // fase vira um bloco independente (sem setas entre os blocos, só um
  // divisor), então uma fase com etapas mais "altas" (comissão com nome
  // completo, por exemplo) não distorce a altura das fases vizinhas, como
  // distorcia quando tudo era uma fileira única.
  const FASE_DA_CHAVE: Record<string, string> = {
    protocolado: 'Protocolo', pautado: 'Protocolo',
    // Pautado 2ª/3ª/4ª/5ª vez entra na mesma fase de "Retirado de pauta"
    // (não em "Protocolo") — sempre vem logo depois de uma retirada, então
    // os dois ficam juntos num bloco só em vez de alternar blocos repetidos.
    retiradoPauta: 'Retirado de pauta', pautado2: 'Retirado de pauta',
    retiradoPauta2: 'Retirado de pauta', pautado3: 'Retirado de pauta',
    retiradoPauta3: 'Retirado de pauta', pautado4: 'Retirado de pauta',
    retiradoPauta4: 'Retirado de pauta', pautado5: 'Retirado de pauta',
    retiradoPauta5: 'Retirado de pauta',
    comissao1: 'Comissões', comissao2: 'Comissões', comissao3: 'Comissões',
    comissaoEspecial: 'Comissões', comissaoConjunta: 'Comissões', dispensaParecer: 'Comissões',
    dispensaIntersticio: 'Situação especial', pedidoVista: 'Situação especial', pedidoAdiamento: 'Situação especial',
    emenda: 'Emenda', emendaVotacao1: 'Emenda', emendaVotacao2: 'Emenda', emendaResultado: 'Emenda',
    votacao1: 'Votação em plenário', votacao2: 'Votação em plenário', resultadoFinal: 'Votação em plenário',
    sancaoVeto: 'Sanção', vetoManutencao: 'Sanção',
    promulgacao: 'Promulgação',
  }
  function faseDoSegmento(seg: typeof segmentos[number]): string {
    if (seg.tipo === 'grupo') return 'Comissões'
    if (seg.tipo === 'fantasma') return 'Sanção'
    return FASE_DA_CHAVE[seg.step.key] || ''
  }
  const blocosFase = useMemo(() => {
    const out: { fase: string; segs: typeof segmentos }[] = []
    segmentos.forEach(seg => {
      const fase = faseDoSegmento(seg)
      const ultimo = out[out.length - 1]
      if (ultimo && ultimo.fase === fase) ultimo.segs.push(seg)
      else out.push({ fase, segs: [seg] })
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segmentos])

  function renderNoFluxo(step: typeof marcados[number]) {
    const isLast = step.key === ultimaChaveMarcada
    // Sanção/Veto (e outras etapas de resultado que não entram no cálculo
    // geral do fluxo) precisam da própria cor: sem isso, um Veto marcado
    // depois do Resultado Final aprovado apareceria verde do mesmo jeito,
    // porque o gráfico já estava "verde" globalmente.
    const negativoLocal = !!step.data?.resultado && NEGATIVOS.has(step.data.resultado)
    // Retirado de Pauta é sempre laranja, a mesma cor do status "Retirado" —
    // independe do resto do fluxo estar verde/vermelho/azul.
    const isRetirado = step.key.startsWith('retiradoPauta')
    // Comissão marcada, mas ainda sem Aprovado/Reprovado: fica azul (em análise). Verde só quando aprovada.
    const comissaoPendente = (CHAVES_COMISSAO.includes(step.key) || step.key === 'comissaoEspecial') && !step.data?.resultado
    return (
      <div className="flex flex-col items-center" style={{ width: '84px' }}>
        <div className={`w-5 h-5 rounded-full flex items-center justify-center shadow-sm ${
          isRetirado ? 'bg-orange-500' :
          negativoLocal || graficoCor === 'vermelho' ? 'bg-red-500' :
          (graficoCor === 'normal' && (isLast || comissaoPendente)) ? 'bg-blue-500' :
          'bg-green-500'
        }`}>
          <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        {/* "Com. 1/2/3" some quando o nó já mostra o nome completo da
            comissão embaixo — o número da coluna é só um rótulo técnico,
            não identifica a comissão pra quem lê. */}
        {!step.data?.comissaoNome && (
          <p className={`text-xs font-semibold mt-1 text-center leading-tight px-1 ${
            isRetirado ? 'text-orange-600' :
            negativoLocal || graficoCor === 'vermelho' ? 'text-red-700' :
            (graficoCor === 'normal' && (isLast || comissaoPendente)) ? 'text-blue-600' :
            'text-gray-700'
          }`}>{step.labelCurto}</p>
        )}
        <p className="text-xs text-gray-400 text-center mt-0.5">{fmtData(step.doneAt)}</p>
        {/* Nome completo da comissão, sem a sigla na frente (a sigla sozinha
            não diz nada pra quem não conhece o sistema) — nesta tela o fluxo
            agora é sempre o "detalhado", agrupado por fase (ver blocosFase
            abaixo), então cada fase tem sua própria altura de linha e o
            nome completo quebrando em 2-3 linhas não distorce as outras
            fases vizinhas como distorcia quando tudo era uma fileira só. */}
        {step.data?.comissaoNome && (
          <span className="mt-1 text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-medium text-center leading-snug break-words">
            {step.data.comissaoNome.includes(' — ') ? step.data.comissaoNome.split(' — ').slice(1).join(' — ') : step.data.comissaoNome}
          </span>
        )}
        {/* Nas comissões e no Resultado Final a cor da bolinha (verde/vermelho)
            já entrega o veredito — escrever "Aprovado"/"Reprovado" embaixo
            seria repetir a mesma informação. Nas demais etapas (votações,
            emenda, sanção/veto) a cor da bolinha segue o estado geral do
            fluxo, não o resultado individual, então o texto continua
            necessário ali. */}
        {step.data?.resultado && !PILL_RESULTADO_OCULTA.has(step.key) && (
          <span className={`mt-1 text-xs px-1.5 py-0.5 rounded font-semibold text-center ${NEGATIVOS.has(step.data.resultado) ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
            {labelResultado(step.key, step.data.resultado)}
          </span>
        )}
        {/* Comissão Especial não mostra nome de membro aqui — "C. Esp." + a
            data já bastam; mostrar só nome1 seria parcial (a comissão pode
            ter até 3 membros) e não identifica a comissão toda. */}
        {step.data?.nome1 && !step.data?.comissaoNome && step.key !== 'comissaoEspecial' && (
          <span className="mt-1 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded text-center leading-snug break-words">{step.data.nome1}</span>
        )}
        {((step.data?.autores?.length || 0) + (step.data?.autoresComissoes?.length || 0)) > 0 && (
          <span className="mt-1 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded text-center leading-snug break-words">
            {[...(step.data?.autores || []), ...(step.data?.autoresComissoes || [])].join(' e ')}
          </span>
        )}
      </div>
    )
  }

  /** Bolinha tracejada azul indicando a próxima etapa esperada, ainda não
   * marcada (hoje só usada para "Aguardando Sanção" após o Resultado Final
   * aprovado) — não é clicável, é só um indicativo visual. */
  function renderNoFantasma(label: string) {
    // Largura maior que os outros nós (56px) porque "Sanção/Veto" não cabe
    // nesse espaço numa linha só — este é sempre o último item da fileira,
    // então sobra espaço. "Aguardando" fica numa legenda curta separada, em
    // vez de grudada no nome (evita estourar a borda do fluxo).
    return (
      <div className="flex flex-col items-center flex-shrink-0" style={{ width: '84px' }}>
        <div className="w-5 h-5 rounded-full border-2 border-dashed border-blue-400 bg-blue-50" />
        <p className="text-[9px] font-bold mt-1 text-center leading-tight text-blue-400 uppercase tracking-wide">Aguardando</p>
        <p className="text-xs font-semibold text-center leading-tight px-1 text-blue-500">{label}</p>
      </div>
    )
  }

  // Comissões (1, 2, 3 e Especial) têm veredito próprio (Aprovado/Reprovado).
  // Uma reprovação em qualquer uma delas já pinta o fluxo de vermelho, mesmo
  // com as demais etapas em aberto. Passar aprovado pelas três sequenciais OU
  // ser aprovado pela Comissão Especial (caminho alternativo, não cumulativo
  // com 1/2/3) já pinta tudo de verde, sem esperar o Resultado Final.
  const algumaComissaoReprovada = [...CHAVES_COMISSAO, 'comissaoEspecial'].some(k => fluxo[k]?.data?.resultado === 'reprovado')
  const todasComissoesAprovadas =
    CHAVES_COMISSAO.every(k => fluxo[k]?.done && fluxo[k]?.data?.resultado === 'aprovado')
    || (fluxo['comissaoEspecial']?.done && fluxo['comissaoEspecial']?.data?.resultado === 'aprovado')

  const graficoCor: 'verde' | 'vermelho' | 'normal' =
    fluxo['resultadoFinal']?.done
      ? fluxo['resultadoFinal'].data?.resultado === 'aprovado' ? 'verde' : 'vermelho'
      : algumaComissaoReprovada
        ? 'vermelho'
        : todasComissoesAprovadas
          ? 'verde'
          : 'normal'

  const diasEmAberto = useMemo(() => {
    const st = fluxo['pautado']
    if (!st?.done || !st.doneAt) return null
    return Math.floor((Date.now() - new Date(st.doneAt).getTime()) / 86400000)
  }, [fluxo])

  // Quando sanciona, o "Dias em Aberto" (que conta pra sempre) vira um total
  // fixo do processo inteiro — do Protocolado até a data da Sanção.
  const diasProcessoConcluido = useMemo(() => {
    const sancao = fluxo['sancaoVeto']
    if (!sancao?.done || sancao.data?.resultado !== 'sancionado') return null
    const protocolado = fluxo['protocolado']
    if (!protocolado?.done || !protocolado.doneAt || !sancao.doneAt) return null
    return Math.floor((new Date(sancao.doneAt).getTime() - new Date(protocolado.doneAt).getTime()) / 86400000)
  }, [fluxo])

  // Resumo do(s) autor(es) pra barra fixa do topo — nome de quem é o único,
  // ou a contagem quando são vários (o nome completo continua no corpo da
  // página, no chip de autor de sempre).
  const autorResumo = autores.length === 1
    ? (autores[0].isPE ? `Poder Executivo - ${autores[0].nome}` : autores[0].nome)
    : autores.length > 1 ? `${autores.length} autores` : null

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setSalvando(true)
    const autorNome = autores.map(a => a.nome).join(' e ') || null
    // Antes só vinculava vereador legislativo — agora o Poder Executivo pode
    // ser uma pessoa cadastrada (prefeito/vice) também, então qualquer autor
    // com id real (isPE ou não) pode ocupar o vínculo.
    const vereadorId = autores.find(a => a.id)?.id || null
    // O status deixa de ser escolhido à mão e passa a ser calculado a partir
    // do próprio fluxo — exceto Arquivado/Retirado, que são decisões
    // administrativas que a função preserva sem alteração.

    // Se alguma etapa tem campos preenchidos mas ninguém clicou em "Marcar"
    // (ex.: preencheu a Comissão Especial inteira e foi direto pro Salvar),
    // aplica automaticamente aqui — sem isso, o que foi digitado se perdia
    // silenciosamente, porque só o fluxo já marcado é enviado ao servidor.
    let fluxoFinal = fluxo
    const autoMarcados: string[] = []
    Object.keys(pending).forEach(key => {
      const etapa = computarEtapaPendente(key)
      if (etapa) {
        fluxoFinal = { ...fluxoFinal, [key]: etapa }
        autoMarcados.push(FLUXO_DEF.find(d => d.key === key)?.label || key)
      }
    })
    if (autoMarcados.length) {
      setFluxo(fluxoFinal)
      setPendingState({})
      toast.info(`Marcado automaticamente ao salvar: ${autoMarcados.join(', ')}`)
    }

    const status = derivarStatusSegov(fluxoFinal, form.status)
    const res = await fetch(`/api/segov/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, status, autorNome, vereadorId, fluxo: fluxoFinal }),
    })
    if (res.ok) { router.refresh(); router.push('/dashboard/segov') }
    else { toast.error('Erro ao salvar'); setSalvando(false) }
  }

  if (carregando) {
    return (
      <div className="flex justify-center items-center py-24">
        <div className="w-8 h-8 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  const inp = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-800/30"
  const inpSm = "w-full border border-gray-200 rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-green-400/60 bg-white"

  /** Uma linha da lista de etapas (lado esquerdo de cada quadrante). */
  function renderLinhaLista(key: string, ativo: boolean, onClick: () => void) {
    const def = FLUXO_DEF.find(d => d.key === key)!
    const state = fluxo[key]
    const done = !!state?.done
    const negativo = NEGATIVOS.has(state?.data?.resultado || '')
    const reservado = done && (def.tipo === 'sancao' || def.tipo === 'comissao' || def.tipo === 'comissao3nomes') && !state?.data?.resultado
    const sufixo = state?.data?.resultado ? ` — ${labelResultado(key, state.data.resultado)}` : ''
    // Selecionar uma etapa não pode apagar a cor do próprio status dela — uma
    // já concluída (verde) continua verde mesmo selecionada; azul fica só
    // pra quem ainda está pendente (é a etapa "sendo preenchida agora").
    const corSelecionada = !done
      ? 'bg-blue-100 text-blue-800'
      : negativo ? 'bg-red-100 text-red-800'
      : reservado ? 'bg-blue-100 text-blue-800'
      : 'bg-green-100 text-green-800'
    return (
      <button key={key} type="button" onClick={onClick}
        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs transition ${
          ativo ? corSelecionada : done ? 'text-gray-700 hover:bg-gray-100' : 'text-gray-400 hover:bg-gray-100'
        }`}>
        <span className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${
          !done ? 'border border-gray-300 bg-white' : negativo ? 'bg-red-500' : reservado ? 'bg-blue-400' : 'bg-green-500'
        }`}>
          {done && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
        </span>
        <span className="font-medium leading-tight whitespace-nowrap">{def.label}{sufixo}</span>
      </button>
    )
  }

  /** Painel de edição da etapa selecionada (lado direito de cada quadrante). */
  function renderPainelDetalhe(key: string) {
    const def = FLUXO_DEF.find(d => d.key === key)!
    const state = fluxo[key]
    const done = !!state?.done
    const p = pending[key] || {}
    const negativo = NEGATIVOS.has(state?.data?.resultado || '')
    const reservado = done && (def.tipo === 'sancao' || def.tipo === 'comissao' || def.tipo === 'comissao3nomes') && !state?.data?.resultado
    // Votações, emenda etc.: o resultado já é sabido na hora (a votação
    // aconteceu naquele dia), então marcar sem escolher Aprovado/Reprovado
    // explicitamente não pode virar "Aprovado" por padrão.
    const faltaEscolhaResultado = !done && def.tipo === 'resultado' && !p.resultado

    return (
      <div key={key}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-base font-semibold text-gray-800">{def.label}</p>
            {done ? (
              <p className={`text-xs mt-0.5 flex items-center gap-1 ${negativo ? 'text-red-600' : reservado ? 'text-blue-600' : 'text-green-600'}`}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                {reservado ? 'Marcada — falta o resultado' : state?.data?.resultado ? `Marcada — ${labelResultado(key, state.data.resultado)}` : 'Marcada'}
              </p>
            ) : (
              <p className="text-xs text-gray-400 mt-0.5">Ainda não marcada</p>
            )}
          </div>
          {done && (
            <button type="button" onClick={() => desmarcar(def.key)}
              className="text-[11px] text-red-400 hover:text-red-600 border border-red-200 hover:border-red-300 hover:bg-red-50 rounded-md px-2 py-1 transition flex-shrink-0">
              Desmarcar
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-4 mb-4">
          {/* Toda etapa aceita data — em branco, assume hoje. Editável mesmo
              depois de marcada, pra lançar proposições antigas e corrigir
              datas erradas. */}
          <div className="w-40">
            <label className="block text-xs text-gray-500 mb-1">Data</label>
            <input type="date"
              value={done ? (state!.doneAt || '').split('T')[0] : (p.data || '')}
              onChange={e => done ? alterarData(def.key, e.target.value) : setPendingData(def.key, 'data', e.target.value)}
              title={def.tipo === 'data' && !done ? 'Informe a data' : undefined}
              className={inpSm} />
          </div>

          {/* Mover no fluxo é mais prático que calcular uma data manualmente
              — os botões ajustam a data por trás das cortinas (1 minuto antes/
              depois do vizinho, sem aparecer pro usuário), então a ordem
              continua vindo só da data, e a bolinha pula pra posição certa
              com um clique. Só pras etapas "livres" já marcadas. */}
          {done && CHAVES_REPOSICIONAR_POR_DATA.includes(def.key) && (
            <div>
              <label className="block text-xs text-gray-500 mb-1">Posição no fluxo</label>
              <div className="flex gap-1">
                <button type="button" onClick={() => moverEtapa(def.key, 'antes')}
                  disabled={marcados.findIndex(m => m.key === def.key) <= 0}
                  title="Mover uma posição antes no fluxo"
                  className="px-2.5 py-1.5 rounded-md border border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition">◀</button>
                <button type="button" onClick={() => moverEtapa(def.key, 'depois')}
                  disabled={marcados.findIndex(m => m.key === def.key) >= marcados.length - 1}
                  title="Mover uma posição depois no fluxo"
                  className="px-2.5 py-1.5 rounded-md border border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition">▶</button>
              </div>
            </div>
          )}

          {def.tipo === 'comissao' && (
            <div className="w-64">
              <label className="block text-xs text-gray-500 mb-1">Comissão</label>
              {done ? (
                <p className="text-sm text-gray-700 px-0.5 py-1.5">{state?.data?.comissaoNome || '—'}</p>
              ) : (
                <select value={p.comissaoId || ''} onChange={e => setPendingData(def.key, 'comissaoId', e.target.value)} className={inpSm}>
                  <option value="">— Selecionar comissão —</option>
                  {comissoes.map((c: any) => <option key={c.id} value={c.id}>{c.sigla ? `${c.sigla} — ${c.nome}` : c.nome}</option>)}
                </select>
              )}
            </div>
          )}

          {def.tipo === 'nome1' && (() => {
            const comExecutivo = CHAVES_NOME1_COM_EXECUTIVO.has(def.key)
            return (
              <div className="w-56">
                <label className="block text-xs text-gray-500 mb-1">{comExecutivo ? 'Vereador ou Executivo' : 'Vereador'}</label>
                {done ? (
                  <p className="text-sm text-gray-700 px-0.5 py-1.5">{state?.data?.nome1 || '—'}</p>
                ) : (
                  <select value={p.nome1 || ''} onChange={e => setPendingData(def.key, 'nome1', e.target.value)} className={inpSm}>
                    <option value="">— Selecionar —</option>
                    {comExecutivo ? (
                      <>
                        <optgroup label="Poder Executivo">
                          {pessoasExecutivo.map((v: any) => <option key={v.id} value={v.nome}>{v.nome}</option>)}
                        </optgroup>
                        <optgroup label="Vereadores">
                          {vereadores.map((v: any) => <option key={v.id} value={primeiroNome(v.nome)}>{primeiroNome(v.nome)}</option>)}
                        </optgroup>
                      </>
                    ) : (
                      vereadores.map((v: any) => <option key={v.id} value={primeiroNome(v.nome)}>{primeiroNome(v.nome)}</option>)
                    )}
                  </select>
                )}
              </div>
            )
          })()}

          {def.key === 'comissaoConjunta' && done && (() => {
            const marcadas = ['comissao1', 'comissao2', 'comissao3'].filter(k => fluxo[k]?.done)
            const escolhidas: string[] = Array.isArray(state?.data?.comissoes) ? state!.data!.comissoes! : marcadas
            if (marcadas.length < 2) return null
            return (
              <div className="w-full">
                <label className="block text-xs text-gray-500 mb-1">Comissões do parecer conjunto</label>
                <div className="flex flex-col gap-1">
                  {marcadas.map(k => {
                    const nome = fluxo[k]?.data?.comissaoNome || k.replace('comissao', 'Comissão ')
                    const rotulo = nome.includes(' — ') ? nome.split(' — ').slice(1).join(' — ') : nome
                    return (
                      <label key={k} className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                        <input type="checkbox" checked={escolhidas.includes(k)} onChange={() => alternarComissaoDoConjunto(k)} className="w-4 h-4 accent-purple-600" />
                        <span>{k.replace('comissao', 'Comissão ')} — {rotulo}</span>
                      </label>
                    )
                  })}
                </div>
                <p className="text-[11px] text-gray-400 mt-1">Desmarque a comissão que deu o parecer à parte. O conjunto precisa de pelo menos 2.</p>
              </div>
            )
          })()}

          {def.tipo === 'comissao3nomes' && (
            <div className="w-full">
              <label className="block text-xs text-gray-500 mb-1">Membros</label>
              {done ? (
                <div className="flex flex-wrap gap-1">
                  {[state?.data?.nome1, state?.data?.nome2, state?.data?.nome3].filter(Boolean).map((n, i) => (
                    <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">{n}</span>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 max-w-md">
                  {(['nome1', 'nome2', 'nome3'] as const).map((campo, i) => (
                    <select key={campo} value={p[campo] || ''} onChange={e => setPendingData(def.key, campo, e.target.value)} className={inpSm}>
                      <option value="">— Membro {i + 1} —</option>
                      {vereadores.map((v: any) => <option key={v.id} value={primeiroNome(v.nome)}>{primeiroNome(v.nome)}{!v.ativo && ' (inativo)'}</option>)}
                    </select>
                  ))}
                </div>
              )}
            </div>
          )}

          {CHAVES_COM_AUTORES.has(def.key) && (() => {
            const listaAtual = (done ? state?.data?.autores : p.autores) || []
            const disponiveis = vereadores.filter((v: any) => !listaAtual.includes(primeiroNome(v.nome)))
            return (
              <div className="w-full">
                <label className="block text-xs text-gray-500 mb-1">Vereador(es) que propuseram (opcional)</label>
                <div className="flex flex-wrap gap-1.5 items-center">
                  {listaAtual.map((nome: string) => (
                    <span key={nome} className="inline-flex items-center gap-1 text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                      {nome}
                      <button type="button"
                        onClick={() => done ? alterarAutores(def.key, nome) : togglePendingAutor(def.key, nome)}
                        className="text-gray-400 hover:text-red-500 transition">×</button>
                    </span>
                  ))}
                  <select value=""
                    onChange={e => { if (e.target.value) { done ? alterarAutores(def.key, e.target.value) : togglePendingAutor(def.key, e.target.value) } }}
                    className="text-xs border border-gray-200 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-green-400/60">
                    <option value="">— Adicionar vereador —</option>
                    {disponiveis.map((v: any) => <option key={v.id} value={primeiroNome(v.nome)}>{primeiroNome(v.nome)}{!v.ativo && ' (inativo)'}</option>)}
                  </select>
                </div>
              </div>
            )
          })()}

          {/* Emenda proposta por uma comissão em vez de (ou além de) um
              vereador — campo separado dos vereadores, usando as comissões
              já cadastradas no sistema. */}
          {CHAVES_COM_AUTORES.has(def.key) && (() => {
            const listaAtual = (done ? state?.data?.autoresComissoes : p.autoresComissoes) || []
            const disponiveis = comissoes.filter((c: any) => !listaAtual.includes(nomeComissao(c) || ''))
            return (
              <div className="w-full mt-3">
                <label className="block text-xs text-gray-500 mb-1">Comissão(ões) que propuseram (opcional)</label>
                <div className="flex flex-wrap gap-1.5 items-center">
                  {listaAtual.map((nome: string) => (
                    <span key={nome} className="inline-flex items-center gap-1 text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded">
                      {nome}
                      <button type="button"
                        onClick={() => done ? alterarAutoresComissao(def.key, nome) : togglePendingAutorComissao(def.key, nome)}
                        className="text-purple-400 hover:text-red-500 transition">×</button>
                    </span>
                  ))}
                  <select value=""
                    onChange={e => { if (e.target.value) { done ? alterarAutoresComissao(def.key, e.target.value) : togglePendingAutorComissao(def.key, e.target.value) } }}
                    className="text-xs border border-gray-200 rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-purple-400/60">
                    <option value="">— Adicionar comissão —</option>
                    {disponiveis.map((c: any) => <option key={c.id} value={nomeComissao(c) || ''}>{nomeComissao(c)}</option>)}
                  </select>
                </div>
              </div>
            )
          })()}
        </div>

        {/* Resultado: obrigatório em votações (já se sabe na hora); opcional
            em comissão/comissão especial/sanção/promulgação, que podem ser
            marcadas reservando o caminho e completadas depois — os mesmos
            botões continuam disponíveis após marcar, pra informar o
            resultado quando ele sair. */}
        {(def.tipo === 'resultado' || def.tipo === 'sancao' || def.tipo === 'comissao' || def.tipo === 'comissao3nomes') && (
          <div className="mb-4">
            <label className="block text-xs text-gray-500 mb-1">
              Resultado {def.tipo === 'resultado' ? '(obrigatório)' : '(opcional agora)'}
            </label>
            <div className="flex gap-2 max-w-xs">
              {getOpcoes(def.key).valores.map((r, i) => {
                const ativo = done ? state?.data?.resultado === r : p.resultado === r
                return (
                  <button key={r} type="button"
                    onClick={() => done ? alterarResultado(def.key, r) : setPendingData(def.key, 'resultado', r)}
                    className={`flex-1 text-xs px-3 py-1.5 rounded-md border transition font-medium ${
                      ativo
                        ? NEGATIVOS.has(r) ? 'border-red-400 bg-red-50 text-red-700' : 'border-green-400 bg-green-50 text-green-700'
                        : 'border-gray-200 text-gray-400 hover:border-gray-300'
                    }`}>
                    {getOpcoes(def.key).labels[i]}
                  </button>
                )
              })}
            </div>
            {def.tipo !== 'resultado' && (
              <p className="text-[11px] text-gray-400 mt-1.5">Pode marcar sem escolher e completar quando sair a decisão.</p>
            )}
          </div>
        )}

        {!done && (
          <button type="button"
            onClick={() => marcar(def.key)}
            disabled={faltaEscolhaResultado}
            title={faltaEscolhaResultado ? `Escolha ${getOpcoes(def.key).labels.join(' ou ')} antes` : undefined}
            className={`text-sm px-4 py-2 rounded-lg font-medium transition ${
              faltaEscolhaResultado ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-green-500 text-white hover:bg-green-600'
            }`}>
            Marcar {def.label.toLowerCase()}
          </button>
        )}
      </div>
    )
  }

  /** Um quadrante completo: lista de etapas agrupadas à esquerda, painel de
      edição da etapa selecionada à direita. */
  function renderQuadrante(grupos: { titulo: string; keys: string[] }[], selecionado: string, onSelecionar: (k: string) => void) {
    return (
      // min-h fixo e igual nos 4 quadrantes — pedido do usuário pra ficarem
      // do mesmo tamanho (largura já vem igual pela grade 2 colunas). Com
      // 380px cabe a lista mais longa (Início e Comissões) e o painel mais
      // cheio sem precisar de rolagem interna; quadrantes com menos itens
      // (Situações Especiais, Emendas) só sobram com espaço em branco.
      <div className="rounded-xl border-2 border-blue-300 bg-white overflow-hidden flex flex-col md:flex-row min-h-[380px]">
        <div className="w-full md:w-[308px] flex-shrink-0 border-b md:border-b-0 md:border-r border-blue-100 bg-gray-50 p-1.5 overflow-x-auto">
          {grupos.map(g => (
            <div key={g.titulo}>
              <p className="text-[10px] font-bold text-gray-600 uppercase tracking-wide px-2.5 pt-2.5 pb-1">{g.titulo}</p>
              {g.keys.map(k => renderLinhaLista(k, k === selecionado, () => onSelecionar(k)))}
            </div>
          ))}
        </div>
        <div className="flex-1 p-4 min-w-0">
          {renderPainelDetalhe(selecionado)}
        </div>
      </div>
    )
  }

  // Agrupamento das 21 etapas em 4 quadrantes (lista + painel de edição
  // cada um), em grade 2x2. Retirado de Pauta saiu do quadrante "Início"
  // (onde ficava meio perdido junto de Protocolado/Pautado) e foi pro
  // mesmo quadrante das outras etapas "livres" (Interstício, Vista,
  // Adiamento) — todas compartilham a mesma natureza de poder acontecer a
  // qualquer momento da tramitação. Vetação de Manutenção do Veto só entra
  // na lista quando faz sentido preenchê-la (depois de Sanção/Veto marcado
  // como "Vetado").
  const quad1Grupos = [
    { titulo: 'Início', keys: ['protocolado', 'pautado'] },
    { titulo: 'Comissões', keys: ['comissao1', 'comissao2', 'comissao3', 'comissaoEspecial', 'comissaoConjunta', 'dispensaParecer'] },
  ]
  // Pautado 2ª/3ª/4ª/5ª vez e suas retiradas só aparecem na lista depois que
  // o ciclo anterior for marcado — pra quem nunca precisou de mais de uma
  // pauta/retirada, essa lista continua exatamente como antes.
  const quad2Grupos = [
    { titulo: 'Situações especiais', keys: [
      'retiradoPauta',
      ...(fluxo['retiradoPauta']?.done ? ['pautado2'] : []),
      ...(fluxo['pautado2']?.done ? ['retiradoPauta2'] : []),
      ...(fluxo['retiradoPauta2']?.done ? ['pautado3'] : []),
      ...(fluxo['pautado3']?.done ? ['retiradoPauta3'] : []),
      ...(fluxo['retiradoPauta3']?.done ? ['pautado4'] : []),
      ...(fluxo['pautado4']?.done ? ['retiradoPauta4'] : []),
      ...(fluxo['retiradoPauta4']?.done ? ['pautado5'] : []),
      ...(fluxo['pautado5']?.done ? ['retiradoPauta5'] : []),
      'dispensaIntersticio', 'pedidoVista', 'pedidoAdiamento',
    ] },
  ]
  const quad3Grupos = [
    { titulo: 'Emendas', keys: ['emenda', 'emendaVotacao1', 'emendaVotacao2', 'emendaResultado'] },
  ]
  const quad4Grupos = [
    { titulo: 'Votação e sanção', keys: ['votacao1', 'votacao2', 'resultadoFinal', 'sancaoVeto', 'promulgacao',
      ...(fluxo['sancaoVeto']?.data?.resultado === 'vetado' ? ['vetoManutencao'] : [])] },
  ]
  const quad1Keys = quad1Grupos.flatMap(g => g.keys)
  const quad2Keys = quad2Grupos.flatMap(g => g.keys)
  const quad3Keys = quad3Grupos.flatMap(g => g.keys)
  const quad4Keys = quad4Grupos.flatMap(g => g.keys)
  // Seleção automática: a primeira etapa ainda não marcada do quadrante (ou
  // a última, se já estiver tudo feito) — até o usuário clicar em outra.
  function selecaoPadrao(keys: string[]) {
    return keys.find(k => !fluxo[k]?.done) || keys[keys.length - 1]
  }
  const selQuad1 = selManual1 && quad1Keys.includes(selManual1) ? selManual1 : selecaoPadrao(quad1Keys)
  const selQuad2 = selManual2 && quad2Keys.includes(selManual2) ? selManual2 : selecaoPadrao(quad2Keys)
  const selQuad3 = selManual3 && quad3Keys.includes(selManual3) ? selManual3 : selecaoPadrao(quad3Keys)
  const selQuad4 = selManual4 && quad4Keys.includes(selManual4) ? selManual4 : selecaoPadrao(quad4Keys)

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-10">
      {/* Barra fixa ao rolar a página (mesmo mecanismo da barra de filtros da
          lista de Proposições), compacta: número/status/dias/autor resumidos
          numa linha só, e Atualizar/Cancelar/Salvar sempre à mão — sem
          precisar rolar até o fim do formulário. Status e Dias em Aberto/
          Duração saem da linha de campos logo abaixo (esse resumo já cobre)
          — o campo Status em si (editável, pra Arquivado/Retirado) continua
          lá. O botão Salvar submete o <form> de baixo via o atributo form=,
          mesmo estando fora dele visualmente. */}
      <div className="sticky top-12 z-30 flex items-center gap-4 bg-gray-100 py-2 will-change-transform">
        <Link href="/dashboard/segov"
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 transition flex-shrink-0">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Voltar
        </Link>

        <div className="flex-1 flex items-center gap-2.5 min-w-0 overflow-x-auto whitespace-nowrap">
          <span className="font-bold text-gray-800">{form.tipo} {formatNumero(form.numero)}/{form.ano}</span>
          <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold flex-shrink-0 ${STATUS_COR[form.status] || 'bg-gray-100 text-gray-700'}`}>
            {form.status}
          </span>
          {diasProcessoConcluido !== null ? (
            <span className="text-xs text-green-600 font-medium flex-shrink-0">Concluído em {diasProcessoConcluido} dias</span>
          ) : diasEmAberto !== null && (
            <span className="text-xs text-gray-400 flex-shrink-0">{diasEmAberto} dias em aberto</span>
          )}
          {autorResumo && <span className="text-xs text-gray-400 flex-shrink-0">· {autorResumo}</span>}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button type="button" onClick={() => window.location.reload()}
            title="Atualizar proposição"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm text-gray-600 border border-gray-300 hover:bg-gray-50 transition">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Atualizar
          </button>
          <Link href="/dashboard/segov"
            className="px-4 py-1.5 rounded-lg text-sm border border-gray-300 text-gray-700 hover:bg-gray-50 transition">
            Cancelar
          </Link>
          <button type="submit" form="form-editar-segov" disabled={salvando}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white transition disabled:opacity-60"
            style={{ background: '#8B0000' }}>
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>

      <form id="form-editar-segov" onSubmit={salvar} className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">

        {/* items-start, não items-end: Status tem uma legenda extra embaixo
            do select que o deixa mais alto que os outros campos — alinhando
            pela base, o rótulo "Status" subia em relação aos demais e dava
            a impressão de estar numa linha à parte. */}
        <div className="flex gap-3 items-start">
          <div className="w-24 flex-shrink-0">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Número</label>
            <input required value={formatNumero(form.numero)}
              onChange={e => set('numero', e.target.value.replace(/\./g, ''))}
              className={inp} />
          </div>
          <div className="w-20 flex-shrink-0">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Ano</label>
            <input value={form.ano} onChange={e => set('ano', e.target.value)} className={inp} />
          </div>
          <div className="w-24 flex-shrink-0">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Tipo</label>
            <select required value={form.tipo} onChange={e => set('tipo', e.target.value)} className={inp}>
              {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          {/* Largura fixa em vez de flex-1 — antes Autor e Status esticavam
              pra dividir o resto da linha, abrindo um vão grande entre os
              dois; assim ficam colados junto de Número/Ano/Tipo. Status
              antes de Autor (trocados de lugar), e os chips de autor
              selecionado ficam do lado, na mesma linha, em vez de numa linha
              própria embaixo — ganha espaço vertical. */}
          <div className="w-48 flex-shrink-0">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Status</label>
            <select value={form.status} onChange={e => set('status', e.target.value)} className={inp}>
              {STATUS_LIST.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <p className="text-[10px] text-gray-400 mt-1 leading-tight">
              Calculado automaticamente pelo fluxo ao salvar — só fica como escolhido aqui se for Arquivado ou Retirado.
            </p>
          </div>
          <div className="w-56 flex-shrink-0">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Autor</label>
            <select onChange={e => { adicionarAutor(e.target.value); e.target.value = '' }} className={inp}>
              <option value="">— Selecionar —</option>
              <optgroup label="Poder Executivo">
                {pessoasExecutivo.map((v: any) => <option key={v.id} value={v.id}>⚡ {v.nome}{v.cargo ? ` (${v.cargo})` : ''}</option>)}
              </optgroup>
              <optgroup label="Vereadores">
                {vereadores.map((v: any) => <option key={v.id} value={v.id}>{v.nome}{!v.ativo && ' (inativo)'}</option>)}
              </optgroup>
            </select>
          </div>
          {autores.length > 0 && (
            <div className="flex-1 min-w-0 flex flex-wrap gap-2 pt-6">
              {autores.map((a, i) => (
                <span key={i} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
                  a.isPE ? 'bg-orange-100 text-orange-800 border border-orange-200' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                }`}>
                  {a.isPE && <span>⚡</span>}
                  {a.isPE ? `Poder Executivo - ${a.nome}` : a.nome}
                  {a.ativo === false && <span className="text-gray-400 font-normal">(inativo)</span>}
                  <button type="button" onClick={() => removerAutor(i)} className="text-gray-400 hover:text-red-500 transition">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {updatedAt && (
          <div className="text-xs text-gray-400">
            Última movimentação: <span className="font-medium text-gray-600">{fmtData(updatedAt)}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Ementa</label>
          <textarea required rows={6} value={form.ementa} onChange={e => set('ementa', e.target.value)}
            className={`${inp} resize-none`} />
        </div>

        <RegimePrazo valor={form} onChange={set} inputClass={inp} />

        <AssuntoSegov segovId={id} inputClass={inp} />
        <AutoriaRelatoria segovId={id} vereadores={vereadores} comissoes={comissoes.map((c: any) => c.nome)} inputClass={inp} />

        <AnexosAnexadas segovId={id} inputClass={inp} />

        <AcompanhamentoNorma segovId={id} tipoProposicao={form.tipo} ementa={form.ementa} inputClass={inp} />

        {/* ─── FLUXO DE TRAMITAÇÃO ─── */}
        <div className="border-t border-gray-100 pt-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-5 flex items-center gap-2">
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            Fluxo de Tramitação
          </h3>

          {marcados.length > 0 && (
            <div className="mb-6 bg-gray-50 rounded-xl border border-gray-200 p-4 overflow-x-auto">
              {/* flex-wrap em vez de rolagem horizontal — fluxos com muitas
                  fases (retirado de pauta mais de uma vez, emenda, etc.)
                  quebram pra linha de baixo em vez de precisar arrastar. */}
              <div className="flex flex-wrap items-start" style={{ gap: '0 0', rowGap: '20px' }}>
                {blocosFase.map((bloco, bi) => (
                  <div key={bi} className={`flex flex-col flex-shrink-0 ${bi > 0 ? 'pl-4 ml-4 border-l border-gray-200' : ''}`}>
                    <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wide mb-2 whitespace-nowrap text-center">{bloco.fase}</p>
                    <div className="flex items-start pt-4" style={{ gap: '12px' }}>
                      {bloco.segs.map((seg, i) => (
                        <div key={i}>
                          {seg.tipo === 'no' ? (
                            renderNoFluxo(seg.step)
                          ) : seg.tipo === 'fantasma' ? (
                            renderNoFantasma(seg.label)
                          ) : (
                            /* Parecer conjunto: as comissões aparecem lado a lado
                               dentro de uma faixa, SEM setas entre elas — foi um
                               ato único. Marcadas por um colchete lilás flutuante
                               por cima, sem caixa ao redor. */
                            <div className="relative flex items-start self-start px-1">
                              <p className="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-bold text-purple-600 text-center uppercase tracking-wide whitespace-nowrap">
                                Parecer Conjunto{fluxo['comissaoConjunta']?.data?.nome1 ? ` — ${fluxo['comissaoConjunta']?.data?.nome1}` : ''}
                              </p>
                              <div className="absolute -top-1 left-0 right-0 h-2">
                                <div className="absolute inset-x-0 top-0 border-t-2 border-purple-300" />
                                <div className="absolute left-0 top-0 w-0.5 h-2 bg-purple-300" />
                                <div className="absolute right-0 top-0 w-0.5 h-2 bg-purple-300" />
                              </div>
                              <div className="flex items-start" style={{ gap: '12px' }}>
                                {seg.steps.map(s => <div key={s.key}>{renderNoFluxo(s)}</div>)}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {marcados.length === 0 && (
            <div className="mb-5 text-xs text-gray-400 italic bg-gray-50 rounded-lg border border-dashed border-gray-200 p-3 text-center">
              Nenhuma etapa marcada ainda. Marque as etapas abaixo para construir o fluxo.
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {renderQuadrante(quad1Grupos, selQuad1, k => setSelManual1(k))}
            {renderQuadrante(quad2Grupos, selQuad2, k => setSelManual2(k))}
            {renderQuadrante(quad3Grupos, selQuad3, k => setSelManual3(k))}
            {renderQuadrante(quad4Grupos, selQuad4, k => setSelManual4(k))}
          </div>
        </div>

      </form>
    </div>
  )
}
