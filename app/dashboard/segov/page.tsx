'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { exportarSegovExcel, exportarSegovPDF, COLUNAS_RELATORIO, type ColunasKey } from '@/lib/segov-export'
import { useTopbar } from '@/contexts/topbar'
import { resolverAutores, situacaoAutores, ehPoderExecutivo } from '@/lib/vereador-match'
import FiltroSituacaoAutor, { SituacaoAutor } from '@/app/components/FiltroSituacaoAutor'
import FiltroVereadorSelect from '@/app/components/FiltroVereadorSelect'
import FiltroPoder, { Poder } from '@/app/components/FiltroPoder'
import PasswordInput from '@/app/components/PasswordInput'
import { usePermissao } from '@/lib/usePermissao'
import AcoesLote from './_components/AcoesLote'
import { useSession } from 'next-auth/react'
import PesquisaProposicoes, { type FiltrosPesquisa } from './_components/PesquisaProposicoes'
import { chavesDoConjunto } from '@/lib/fluxo-conjunto'
import { calcularPrazo, textoPrazo, rotuloRegime } from '@/lib/regime-tramitacao'

const FLUXO_DEF = [
  { key: 'protocolado',         labelCurto: 'Prot.'    },
  { key: 'pautado',             labelCurto: 'Pautado'  },
  { key: 'retiradoPauta',       labelCurto: 'Retirado' },
  // labelCurto sem o ordinal de propósito — no fluxo repete "Pautado"/
  // "Retirado" igual ao 1º ciclo.
  { key: 'pautado2',            labelCurto: 'Pautado' },
  { key: 'retiradoPauta2',      labelCurto: 'Retirado' },
  { key: 'pautado3',            labelCurto: 'Pautado' },
  { key: 'retiradoPauta3',      labelCurto: 'Retirado' },
  { key: 'pautado4',            labelCurto: 'Pautado' },
  { key: 'retiradoPauta4',      labelCurto: 'Retirado' },
  { key: 'pautado5',            labelCurto: 'Pautado' },
  { key: 'retiradoPauta5',      labelCurto: 'Retirado' },
  { key: 'comissao1',           labelCurto: 'Com. 1'   },
  { key: 'comissao2',           labelCurto: 'Com. 2'   },
  { key: 'comissao3',           labelCurto: 'Com. 3'   },
  { key: 'comissaoEspecial',    labelCurto: 'C. Esp.'  },
  { key: 'comissaoConjunta',    labelCurto: 'C. Conj.' },
  { key: 'dispensaParecer',     labelCurto: 'D. Par.'  },
  { key: 'dispensaIntersticio', labelCurto: 'D. Int.'  },
  { key: 'pedidoVista',         labelCurto: 'P. Vista' },
  { key: 'pedidoAdiamento',     labelCurto: 'P. Adj.'  },
  { key: 'emenda',              labelCurto: 'Emenda'    },
  { key: 'emendaVotacao1',      labelCurto: '1º V.Emd.'  },
  { key: 'emendaVotacao2',      labelCurto: '2º V.Emd.'  },
  { key: 'emendaResultado',     labelCurto: 'Res. Emd.'  },
  { key: 'votacao1',            labelCurto: '1ª Vot.'   },
  { key: 'votacao2',            labelCurto: '2ª Vot.'   },
  { key: 'resultadoFinal',      labelCurto: 'Resultado'  },
  { key: 'sancaoVeto',          labelCurto: 'Sanção/Veto' },
  { key: 'vetoManutencao',      labelCurto: 'V. Veto'    },
  { key: 'promulgacao',         labelCurto: 'Promul.'    },
]

const NEGATIVOS = new Set(['reprovado', 'vetado'])
const CHAVES_COMISSAO = ['comissao1', 'comissao2', 'comissao3']
// Etapas em que a cor da bolinha já é o próprio veredito — ver graficoCor.
const PILL_RESULTADO_OCULTA = new Set([...CHAVES_COMISSAO, 'comissaoEspecial', 'resultadoFinal'])
const OPCOES_POR_CHAVE: Record<string, { valores: [string, string]; labels: [string, string] }> = {
  sancaoVeto: { valores: ['sancionado', 'vetado'], labels: ['Sancionado', 'Vetado'] },
  vetoManutencao: { valores: ['aprovado', 'reprovado'], labels: ['Manter Veto', 'Derrubar Veto'] },
  promulgacao: { valores: ['promulgado', 'vetado'], labels: ['Promulgado', 'Vetado'] },
}
// Sanção/Veto e Promulgação são escolhidas como caminho primeiro (igual
// comissão) — o resultado só chega depois, então marcadas sem resultado
// ainda não valem como nó normal do fluxo, viram a bolinha fantasma.
const CHAVES_SANCAO = ['sancaoVeto', 'promulgacao']
// Etapas que podem acontecer a qualquer momento da tramitação — reposiciona
// pela DATA real delas em vez da ordem fixa do array (ver editar/page.tsx).
const CHAVES_REPOSICIONAR_POR_DATA = [
  'retiradoPauta', 'pautado2', 'retiradoPauta2', 'pautado3', 'retiradoPauta3',
  'pautado4', 'retiradoPauta4', 'pautado5', 'retiradoPauta5',
  'dispensaIntersticio', 'dispensaParecer', 'pedidoVista', 'pedidoAdiamento',
]
// Classificação de cada etapa numa fase do processo — usada pelo fluxo
// "detalhado" (ver editar/page.tsx), que agrupa as etapas por fase com
// legenda em texto completo, em vez de siglas soltas numa fileira só.
const FASE_DA_CHAVE: Record<string, string> = {
  protocolado: 'Protocolo', pautado: 'Protocolo',
  // Pautado 2ª/3ª/4ª/5ª vez entra na mesma fase de "Retirado de pauta" (não
  // em "Protocolo") — sempre vem logo depois de uma retirada, então os dois
  // ficam juntos num bloco só em vez de alternar blocos repetidos.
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
function labelResultadoCurto(key: string, valor?: string) {
  if (!valor) return ''
  const { valores, labels } = OPCOES_POR_CHAVE[key] || { valores: ['aprovado', 'reprovado'], labels: ['Aprov.', 'Reprov.'] }
  const i = valores.indexOf(valor)
  return i >= 0 ? labels[i] : valor
}

function fmtFluxoData(iso?: string) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

// As 4 chaves que podem virar um marco extra (roxo) no resumo de 4 marcos,
// entre "comissões" e "votação" — ver marcos/situacoesEspeciais no render.
const SITUACOES_ESPECIAIS_DEF = [
  { key: 'dispensaParecer',     label: 'Dispensa de Parecer' },
  { key: 'dispensaIntersticio', label: 'Dispensa de Interstício' },
  { key: 'pedidoVista',         label: 'Pedido de Vista' },
  { key: 'pedidoAdiamento',     label: 'Pedido de Adiamento' },
]
type MarcoItem = { label: string; feito: boolean; data?: string; tipo?: 'especial'; nome?: string }

const STATUS_LIST = ['Aguardando', 'Em análise', 'Aprovado', 'Sancionado', 'Promulgado', 'Rejeitado', 'Arquivado', 'Retirado']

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

export default function SeggovPage() {
  const { setLeftContent, setRightContent } = useTopbar()
  const router = useRouter()
  const podeCriar = usePermissao('podeCriar')
  const podeImportar = usePermissao('podeImportar')
  const podeExportar = usePermissao('podeExportar')
  const podeExcluir = usePermissao('podeExcluir')
  const podeEditar = usePermissao('podeEditar')
  // quem só visualiza não abre a tela de edição ao clicar no cartão
  const podeAbrirEdicao = usePermissao('podeEditar')
  const [itens, setItens] = useState<any[]>([])
  const [vereadores, setVereadores] = useState<any[]>([])
  const [tiposProposicao, setTiposProposicao] = useState<{ id: string; nome: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [excluindo, setExcluindo] = useState(false)
  // Excluir em lote exige digitar a senha de login de novo (mesma tela de
  // "área restrita" das Indicações, ver /api/auth/reautenticar) — proteção a
  // mais além do botão em si, já que apaga proposições em lote sem volta.
  const [modalExcluir, setModalExcluir] = useState(false)
  const [senhaExcluir, setSenhaExcluir] = useState('')
  const [erroSenhaExcluir, setErroSenhaExcluir] = useState('')
  const [verificandoSenha, setVerificandoSenha] = useState(false)
  const [menuRelatorios, setMenuRelatorios] = useState(false)
  const [modalRelatorio, setModalRelatorio] = useState(false)
  const [formatoRelatorio, setFormatoRelatorio] = useState<'excel' | 'pdf'>('pdf')
  const [colunasSel, setColunasSel] = useState<Set<ColunasKey>>(
    new Set(COLUNAS_RELATORIO.map(c => c.key))
  )

  // Fluxo de cada cartão: resumido (4 marcos grandes, tipo rastreamento de
  // encomenda) por padrão, ou detalhado (agrupado por fase, com nome
  // completo das comissões) quando ligado — vale pra todos os cartões de
  // uma vez, alternado pelo botão na barra de filtros.
  const [flowDetalhado, setFlowDetalhado] = useState(false)
  // usuários com 'fluxo resumido' no cadastro veem sempre o fluxo resumido (sem o botão de alternar)
  const { data: sessaoFluxo } = useSession()
  const usuarioFluxo = sessaoFluxo?.user as any
  const fluxoTravado = !!usuarioFluxo?.fluxoResumido && usuarioFluxo?.perfil !== 'master' && usuarioFluxo?.perfil !== 'admin'

  // Filtros por coluna (busca livre, aplicados sobre os itens já carregados)
  const [colProposicao, setColProposicao] = useState('')
  const [colEmenta, setColEmenta] = useState('')
  const [colVereador, setColVereador] = useState('')
  // Conjunto, não string única — permite marcar vários status ao mesmo tempo
  // (ex.: "Em análise" + "Aprovado" juntos).
  const [colStatus, setColStatus] = useState<Set<string>>(new Set())
  const [colTipo, setColTipo] = useState('')
  const [colAno, setColAno] = useState('')
  const [filtroSituacaoAutor, setFiltroSituacaoAutor] = useState<SituacaoAutor>('ativos')
  const [filtroPoder, setFiltroPoder] = useState<Poder>('')
  // vem da pesquisa por pergunta: só proposições sem movimentação há N dias (0 = sem esse filtro)
  const [paradoDias, setParadoDias] = useState(0)
  const [mostrarFiltros, setMostrarFiltros] = useState(false) // celular: filtros extras recolhidos

  const vereadoresParaFiltro = useMemo(() => vereadores.filter(v =>
    filtroSituacaoAutor === 'todos' ? true : filtroSituacaoAutor === 'ativos' ? v.ativo !== false : v.ativo === false
  ), [vereadores, filtroSituacaoAutor])

  useEffect(() => {
    // Só limpa se os vereadores já carregaram — sem essa checagem, o filtro
    // restaurado do sessionStorage (ver abaixo) era apagado antes da lista de
    // vereadores chegar da API, porque nesse instante vereadoresParaFiltro
    // ainda está vazio.
    if (colVereador && vereadores.length > 0 && !vereadoresParaFiltro.some(v => v.id === colVereador)) setColVereador('')
  }, [vereadoresParaFiltro]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lembra o filtro aplicado (busca, ano, status, vereador etc.) entre uma
  // visita e outra desta tela — principalmente ao abrir uma proposição pra
  // editar e depois clicar em Voltar ou Salvar: sem isso, a lista sempre
  // voltava zerada, sem o filtro que o usuário tinha aplicado.
  const FILTROS_SEGOV_KEY = 'segov-filtros-lista'
  useEffect(() => {
    try {
      const salvo = sessionStorage.getItem(FILTROS_SEGOV_KEY)
      if (!salvo) return
      const f = JSON.parse(salvo)
      if (f.colProposicao) setColProposicao(f.colProposicao)
      if (f.colEmenta) setColEmenta(f.colEmenta)
      if (f.colVereador) setColVereador(f.colVereador)
      if (Array.isArray(f.colStatus) && f.colStatus.length) setColStatus(new Set(f.colStatus))
      if (f.colTipo) setColTipo(f.colTipo)
      if (f.colAno) setColAno(f.colAno)
      if (f.filtroSituacaoAutor) setFiltroSituacaoAutor(f.filtroSituacaoAutor)
      if (f.filtroPoder) setFiltroPoder(f.filtroPoder)
    } catch {}
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTROS_SEGOV_KEY, JSON.stringify({
        colProposicao, colEmenta, colVereador, colStatus: Array.from(colStatus), colTipo, colAno, filtroSituacaoAutor, filtroPoder,
      }))
    } catch {}
  }, [colProposicao, colEmenta, colVereador, colStatus, colTipo, colAno, filtroSituacaoAutor, filtroPoder])

  async function carregar() {
    setLoading(true)
    setSelecionados(new Set())
    const res = await fetch('/api/segov')
    setItens(await res.json())
    setLoading(false)
  }

  useEffect(() => {
    fetch('/api/vereadores?poder=legislativo&ativo=false').then(r => r.json()).then(setVereadores)
    fetch('/api/config-opcoes?tipo=tipo_proposicao').then(r => r.json()).then(setTiposProposicao)
    carregar()
  }, [])

  function toggleItem(id: string) {
    setSelecionados(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleTodos() {
    if (todosSelecionados) {
      setSelecionados(prev => {
        const next = new Set(prev)
        itensExibidos.forEach(i => next.delete(i.id))
        return next
      })
    } else {
      setSelecionados(prev => new Set([...Array.from(prev), ...itensExibidos.map(i => i.id)]))
    }
  }

  // Confirma a senha no servidor (/api/auth/reautenticar — mesma checagem
  // usada na área restrita de Indicações) antes de excluir de verdade.
  async function confirmarExclusaoComSenha(e: React.FormEvent) {
    e.preventDefault()
    setErroSenhaExcluir('')
    setVerificandoSenha(true)
    try {
      const res = await fetch('/api/auth/reautenticar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senha: senhaExcluir }),
      })
      if (!res.ok) {
        const d = await res.json()
        setErroSenhaExcluir(d.error || 'Senha incorreta')
        return
      }
      setModalExcluir(false)
      setSenhaExcluir('')
      await excluirSelecionados()
    } finally {
      setVerificandoSenha(false)
    }
  }

  async function excluirSelecionados() {
    setExcluindo(true)
    await Promise.all(Array.from(selecionados).map(id => fetch(`/api/segov/${id}`, { method: 'DELETE' })))
    setExcluindo(false)
    carregar()
  }

  function passaFiltrosBase(item: any, exceto?: 'status' | 'tipo') {
    if (colProposicao) {
      const ref = `${item.tipo} ${item.numero}/${item.ano}`.toLowerCase()
      if (!ref.includes(colProposicao.toLowerCase())) return false
    }
    if (colEmenta && !(item.ementa || '').toLowerCase().includes(colEmenta.toLowerCase())) return false
    if (filtroPoder) {
      const exec = ehPoderExecutivo(item)
      if (filtroPoder === 'executivo' && !exec) return false
      if (filtroPoder === 'legislativo' && exec) return false
    }
    if (colVereador || filtroSituacaoAutor !== 'todos') {
      const autores = resolverAutores(item.vereador, item.autorNome, vereadores)
      if (colVereador && !autores.some(a => a.vereadorId === colVereador)) return false
      if (filtroSituacaoAutor !== 'todos' && situacaoAutores(autores) !== filtroSituacaoAutor) return false
    }
    if (exceto !== 'status' && colStatus.size > 0 && !colStatus.has(item.status)) return false
    if (exceto !== 'tipo' && colTipo && item.tipo !== colTipo) return false
    if (colAno && String(item.ano) !== colAno) return false
    if (paradoDias > 0) {
      const ref = new Date(item.updatedAt || item.createdAt || Date.now()).getTime()
      if ((Date.now() - ref) / 86400000 < paradoDias) return false
    }
    return true
  }

  const anosDisponiveis = useMemo(
    () => Array.from(new Set(itens.map(i => i.ano))).sort((a, b) => b - a),
    [itens]
  )

  const itensExibidos = useMemo(() => itens.filter(item => passaFiltrosBase(item)),
    [itens, colProposicao, colEmenta, colVereador, colStatus, colTipo, colAno, filtroSituacaoAutor, filtroPoder, paradoDias, vereadores])

  const contagemPorStatus = useMemo(() => {
    const mapa: Record<string, number> = {}
    itens.forEach(item => { if (passaFiltrosBase(item, 'status')) mapa[item.status] = (mapa[item.status] || 0) + 1 })
    return mapa
  }, [itens, colProposicao, colEmenta, colVereador, colTipo, colAno, filtroSituacaoAutor, filtroPoder, paradoDias, vereadores])

  const contagemPorTipo = useMemo(() => {
    const mapa: Record<string, number> = {}
    itens.forEach(item => { if (passaFiltrosBase(item, 'tipo')) mapa[item.tipo] = (mapa[item.tipo] || 0) + 1 })
    return mapa
  }, [itens, colProposicao, colEmenta, colVereador, colStatus, colAno, filtroSituacaoAutor, filtroPoder, paradoDias, vereadores])

  const filtrosColunaAtivos = colProposicao || colEmenta || colVereador || colStatus.size > 0 || colTipo || colAno || filtroSituacaoAutor !== 'ativos' || filtroPoder || paradoDias > 0

  function limparFiltrosColuna() {
    setColProposicao(''); setColEmenta(''); setColVereador(''); setColStatus(new Set()); setColTipo(''); setColAno(''); setFiltroSituacaoAutor('ativos'); setFiltroPoder(''); setParadoDias(0)
  }

  function toggleStatus(s: string) {
    setColStatus(prev => {
      const next = new Set(prev)
      next.has(s) ? next.delete(s) : next.add(s)
      return next
    })
  }

  const todosSelecionados = itensExibidos.length > 0 && itensExibidos.every(i => selecionados.has(i.id))
  const algunsSelecionados = itensExibidos.some(i => selecionados.has(i.id)) && !todosSelecionados

  const itensParaExportar = selecionados.size > 0
    ? itensExibidos.filter(i => selecionados.has(i.id))
    : itensExibidos

  // Injeta título + botões no topbar global
  useEffect(() => {
    const btn = "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-normal leading-5 transition"
    setLeftContent(
      <div className="flex items-center justify-between w-full pr-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-700">Secretaria de Governo</span>
        </div>
        <div className="flex items-center gap-2">
          {/* Antes do "+ Nova Proposição" de propósito — longe do
              "Relatório" (que fica mais à direita), pra não ser clicado sem
              querer no lugar de outro botão. Só aparece com seleção. */}
          {podeEditar && selecionados.size > 0 && (
            <AcoesLote ids={Array.from(selecionados)} opcoes={itens} aoTerminar={() => { setSelecionados(new Set()); carregar() }} />
          )}
          {podeExcluir && selecionados.size > 0 && (
            <button onClick={() => setModalExcluir(true)} disabled={excluindo}
              className={`${btn} text-white bg-red-400 hover:bg-red-500 disabled:opacity-60`}>
              {excluindo
                ? <svg className="animate-spin w-3.5 h-3.5" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                : <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
              }
              Excluir {selecionados.size} selecionado{selecionados.size > 1 ? 's' : ''}
            </button>
          )}
          <Link href="/dashboard/segov/relatorios" className="text-sm text-blue-700 hover:underline px-2">Relatórios</Link>
          <Link href="/dashboard/segov/protocolo" className="text-sm text-blue-700 hover:underline px-2">Protocolo</Link>
          <Link href="/dashboard/segov/normas" className="text-sm text-blue-700 hover:underline px-2">Normas</Link>
          {podeCriar && (
            <Link href="/dashboard/segov/novo"
              className={`${btn} text-white`}
              style={{ background: '#8B0000' }}>
              + Nova Proposição
            </Link>
          )}
          {podeImportar && (
            <Link href="/dashboard/segov/importar"
              className={`${btn} text-white bg-green-600 hover:bg-green-700`}>
              Importar Pauta
            </Link>
          )}
          {podeExportar && (
            <button onClick={() => setModalRelatorio(true)}
              className={`${btn} text-white bg-blue-600 hover:bg-blue-700`}>
              {selecionados.size > 0 ? `Relatório (${selecionados.size} selecionado${selecionados.size > 1 ? 's' : ''})` : 'Relatórios'}
            </button>
          )}
        </div>
      </div>
    )
    return () => setLeftContent(null)
  }, [itensExibidos, selecionados, podeCriar, podeImportar, podeExportar, podeExcluir, excluindo])

  // O botão Excluir ficava no topbar, colado no "Relatório" — fácil de
  // clicar sem querer indo pra outro botão. Saiu de lá: agora é só um ícone
  // pequeno junto do indicador "N selecionado(s)" na barra de filtros (ver
  // mais abaixo), longe dos outros botões de ação.
  useEffect(() => { setRightContent(null) }, [])

  function toggleColuna(key: ColunasKey) {
    setColunasSel(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  function exportar() {
    if (formatoRelatorio === 'excel') {
      const cols = COLUNAS_RELATORIO.map(c => c.key).filter(k => colunasSel.has(k))
      if (cols.length === 0) return
      exportarSegovExcel(itensParaExportar, cols, 'segov.xlsx')
    } else {
      // O PDF reproduz o cartão da tela inteiro (não depende da seleção de
      // colunas) e segue o mesmo modo de fluxo ligado no botão da barra de
      // filtros — sem escolha duplicada aqui, pra nunca sair diferente do
      // que a tela está mostrando.
      exportarSegovPDF(itensParaExportar, undefined, 'segov.pdf', flowDetalhado)
    }
    setModalRelatorio(false)
  }

  return (
    <div className="space-y-2">

      <PesquisaProposicoes
        itens={itens}
        vereadores={vereadores}
        statusList={STATUS_LIST}
        total={itensExibidos.length}
        aplicar={(f: FiltrosPesquisa) => {
          setColProposicao(f.proposicao || ''); setColEmenta(f.ementa || ''); setColVereador(f.vereadorId || '')
          setColStatus(new Set(f.status || [])); setColTipo(f.tipo || ''); setColAno(f.ano ? String(f.ano) : '')
          setParadoDias(f.paradoDias || 0); setFiltroPoder((f.poder as Poder) || ''); setFiltroSituacaoAutor('todos')
        }}
        limpar={limparFiltrosColuna}
      />

      {/* Barra de filtros + facetas de status: um único bloco fixo logo abaixo
          do cabeçalho do sistema (48px), enquanto rola só a lista de
          proposições. As duas ficam dentro do MESMO sticky (em vez de cada
          uma ter o seu com um "top" calculado à mão) pra nunca se
          desalinharem entre si durante o scroll. will-change força esse
          bloco pra própria camada de composição — sem isso, arrastar a
          barra de rolagem (diferente de rodinha do mouse) fazia o navegador
          repintar o sticky com atraso e ele "andava" junto por um instante. */}
      {/* celular: sem "grudar" no topo (o bloco ocupava metade da tela e a lista aparecia por trás) */}
      <div className="md:sticky md:top-12 md:z-30 bg-gray-100 space-y-2 pb-2 md:will-change-transform">
      <div className="bg-white rounded-xl border border-gray-200 p-3 flex flex-wrap md:flex-nowrap gap-1.5 items-center md:overflow-x-auto">
        {filtrosColunaAtivos && (
          <button onClick={limparFiltrosColuna}
            className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 hover:border-red-300 transition flex-shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg">
            Limpar
          </button>
        )}
        {/* Buscas mais usadas da tela (principalmente por número) — bem mais
            destacadas que os outros filtros: campo maior, borda azul e ícone
            de lupa, em vez de discretas iguais aos demais. Anel azul indica
            visualmente qual filtro está com algo selecionado — antes todos
            os campos pareciam sempre "vazios", mesmo com filtro aplicado, e
            só dava pra saber pela contagem de itens. */}
        <div className="relative flex-shrink-0 w-28 md:w-auto">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
          </svg>
          <input value={colProposicao} onChange={e => setColProposicao(e.target.value)}
            placeholder="Buscar nº..."
            className={`border-2 border-blue-200 rounded-lg pl-8 pr-3 py-2 text-sm font-medium focus:outline-none focus:border-blue-400 w-full md:w-32 ${colProposicao ? 'ring-2 ring-blue-400' : ''}`} />
        </div>
        <div className="relative flex-1 min-w-0 md:min-w-[160px]">
          <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
          </svg>
          <input value={colEmenta} onChange={e => setColEmenta(e.target.value)}
            placeholder="Buscar palavra…"
            className={`border-2 border-blue-200 rounded-lg pl-8 pr-3 py-2 text-sm font-medium focus:outline-none focus:border-blue-400 w-full ${colEmenta ? 'ring-2 ring-blue-400' : ''}`} />
        </div>
        <button type="button" onClick={() => setMostrarFiltros(v => !v)}
          className={`md:hidden flex-shrink-0 text-xs font-semibold px-3 py-2 rounded-lg border ${mostrarFiltros || filtrosColunaAtivos ? 'border-blue-400 text-blue-700 bg-blue-50' : 'border-gray-200 text-gray-600 bg-white'}`}>
          Filtros {mostrarFiltros ? '▴' : '▾'}
        </button>
        <div className={`${mostrarFiltros ? 'flex' : 'hidden'} md:contents flex-wrap gap-1.5 w-full`}>
        <FiltroPoder value={filtroPoder} onChange={setFiltroPoder} className="flex-shrink-0" />
        <FiltroVereadorSelect vereadores={vereadoresParaFiltro} value={colVereador} onChange={setColVereador}
          className={`w-32 flex-shrink-0 ${colVereador ? 'ring-2 ring-blue-400' : ''}`} />
        <FiltroSituacaoAutor value={filtroSituacaoAutor} onChange={setFiltroSituacaoAutor} className="flex-shrink-0" />
        <select value={colAno} onChange={e => setColAno(e.target.value)}
          className={`border border-gray-200 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-800/30 w-16 flex-shrink-0 ${colAno ? 'ring-2 ring-blue-400' : ''}`}>
          <option value="">Ano</option>
          {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={colTipo} onChange={e => setColTipo(e.target.value)}
          className={`border border-gray-200 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-800/30 w-36 flex-shrink-0 ${colTipo ? 'ring-2 ring-blue-400' : ''}`}>
          <option value="">Todos os tipos ({Object.values(contagemPorTipo).reduce((a, b) => a + b, 0)})</option>
          {tiposProposicao.map(t => <option key={t.id} value={t.nome}>{t.nome} ({contagemPorTipo[t.nome] || 0})</option>)}
        </select>
        </div>
        <div className="ml-auto flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
          <input type="checkbox"
            checked={todosSelecionados}
            ref={el => { if (el) el.indeterminate = algunsSelecionados }}
            onChange={toggleTodos}
            className="w-4 h-4 accent-red-800 cursor-pointer" />
          <span className="text-xs text-gray-500">
            {!loading && `${itensExibidos.length}${filtrosColunaAtivos && itensExibidos.length !== itens.length ? ` de ${itens.length}` : ''} item(s)`}
          </span>
          {selecionados.size > 0 && (
            <button onClick={() => setSelecionados(new Set())}
              className="text-xs text-red-600 font-medium hover:underline">
              · {selecionados.size} selecionado(s) ✕
            </button>
          )}
        </div>
      </div>

      {/* Cada status agora pode ser marcado junto com outros (ex.: "Em
          análise" + "Aprovado" ao mesmo tempo) — clique de novo pra
          desmarcar. "Todos" volta a mostrar tudo, limpando a seleção. Botões
          maiores (px-4 py-2, text-sm) a pedido do usuário. */}
      <div className="bg-white rounded-xl border border-gray-200 px-3 py-2 flex gap-2 items-center flex-nowrap overflow-x-auto md:flex-wrap md:overflow-visible">
        <button onClick={() => setColStatus(new Set())}
          className={`flex-shrink-0 whitespace-nowrap text-xs md:text-sm font-medium px-3 md:px-4 py-1.5 md:py-2 rounded-full border transition ${
            colStatus.size === 0 ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
          }`}>
          Todos ({Object.values(contagemPorStatus).reduce((a, b) => a + b, 0)})
        </button>
        {STATUS_LIST.map(s => {
          const ativo = colStatus.has(s)
          const cor = STATUS_COR[s]
          return (
            <button key={s} onClick={() => toggleStatus(s)}
              className={`flex-shrink-0 whitespace-nowrap text-xs md:text-sm font-medium px-3 md:px-4 py-1.5 md:py-2 rounded-full border transition ${
                ativo ? `${cor} border-transparent ring-2 ring-offset-1 ring-gray-300` : `${cor} border-transparent opacity-60 hover:opacity-100`
              }`}>
              {s} ({contagemPorStatus[s] || 0})
            </button>
          )
        })}
        {/* Bem no final da fileira de status, à direita — sem linha própria
            (pedido do usuário). Desligado é cinza escuro (não mais azul
            claro), pra ficar claro que é um "outro estado", não uma versão
            fraca do mesmo azul. */}
        {!fluxoTravado && <button onClick={() => setFlowDetalhado(v => !v)}
          className={`ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition flex-shrink-0 whitespace-nowrap ${
            flowDetalhado ? 'bg-indigo-700 text-white hover:bg-indigo-800' : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" />
          </svg>
          {flowDetalhado ? 'Fluxo detalhado' : 'Fluxo resumido'}
        </button>}
      </div>
      </div>

      {/* Lista de cards */}
      {loading ? (
        <div className="flex justify-center items-center py-16">
          <div className="w-8 h-8 border-4 border-red-800 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : itens.length === 0 ? (
        <div className="text-center py-16 text-gray-400 bg-white rounded-xl border border-gray-200">
          <svg className="w-12 h-12 mx-auto mb-3 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p className="font-medium">Nenhum item encontrado</p>
          <p className="text-sm mt-1">Cadastre um novo item ou ajuste os filtros</p>
        </div>
      ) : itensExibidos.length === 0 ? (
        <div className="text-center py-10 text-gray-400 bg-white rounded-xl border border-gray-200 text-sm">
          Nenhum item corresponde aos filtros.{' '}
          <button onClick={limparFiltrosColuna} className="text-red-700 hover:underline">Limpar filtros</button>
        </div>
      ) : (
        <div className="space-y-2">
          {itensExibidos.map((item: any) => {
            const sel = selecionados.has(item.id)
            const fluxo = (item.fluxo || {}) as Record<string, { done: boolean; doneAt?: string; data?: any }>
            const marcadosBase = FLUXO_DEF
              // Sanção/Veto e Promulgação marcadas mas sem resultado ainda são
              // só um caminho reservado — não entram como nó normal, viram a
              // bolinha fantasma mais abaixo.
              .filter(d => fluxo[d.key]?.done && !(CHAVES_SANCAO.includes(d.key) && !fluxo[d.key]?.data?.resultado))
              .map(d => ({ ...d, doneAt: fluxo[d.key]?.doneAt, data: fluxo[d.key]?.data }))
            // Reposiciona as etapas "livres" (ver CHAVES_REPOSICIONAR_POR_DATA)
            // pela data real, mesclando-as entre as fixas (que mantêm a ordem
            // original entre si). Ordena as livres pela própria data ANTES de
            // mesclar — mesclar direto na ordem do array, comparando com a
            // data antiga de livres ainda não tratadas, jogava a etapa lá pro
            // final ou de volta pro lugar de origem. Empate → livre entra
            // antes da vizinha (ver editar/page.tsx) — exceto "Retirado de
            // Pauta", que no empate entra DEPOIS: sem isso, um retirado no
            // mesmo dia do próprio "Pautado" aparecia antes dele.
            const fixas = marcadosBase.filter(m => !CHAVES_REPOSICIONAR_POR_DATA.includes(m.key))
            const livres = marcadosBase
              .filter(m => CHAVES_REPOSICIONAR_POR_DATA.includes(m.key))
              .sort((a, b) => (a.doneAt || '').localeCompare(b.doneAt || ''))
            // Desempate por data igual: usa a ordem original do FLUXO_DEF em
            // vez de sempre saltar pro início do array (ver editar/page.tsx).
            const idxDef = (key: string) => FLUXO_DEF.findIndex(d => d.key === key)
            const marcados = [...fixas]
            livres.forEach(item => {
              const ehRetirada = item.key.startsWith('retiradoPauta')
              let posicao = marcados.findIndex(m => {
                const dM = m.doneAt || '', dItem = item.doneAt || ''
                if (dM !== dItem) return ehRetirada ? dM > dItem : dM >= dItem
                return ehRetirada ? idxDef(m.key) > idxDef(item.key) : idxDef(m.key) >= idxDef(item.key)
              })
              if (posicao === -1) posicao = marcados.length
              marcados.splice(posicao, 0, item)
            })
            // Mesma regra da tela de edição: reprovação em qualquer comissão (1/2/3
            // ou Especial) já pinta tudo de vermelho; aprovação nas três sequenciais
            // OU na Especial já pinta tudo de verde, sem esperar o Resultado Final.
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
            const pautadoDoneAt = fluxo['pautado']?.doneAt
            const diasAberto = pautadoDoneAt
              ? Math.floor((Date.now() - new Date(pautadoDoneAt).getTime()) / 86400000)
              : null
            // Sancionado: total fixo do processo inteiro (Protocolado até a
            // Sanção), em vez de continuar contando pra sempre desde o Pautado.
            const sancaoDoneAt = fluxo['sancaoVeto']?.data?.resultado === 'sancionado' ? fluxo['sancaoVeto']?.doneAt : null
            const protocoladoDoneAt = fluxo['protocolado']?.doneAt
            const diasProcessoConcluido = sancaoDoneAt && protocoladoDoneAt
              ? Math.floor((new Date(sancaoDoneAt).getTime() - new Date(protocoladoDoneAt).getTime()) / 86400000)
              : null

            // Parecer conjunto: as comissões entram numa faixa única, sem setas
            // entre elas — enfileirá-las sugeriria tramitação sequencial.
            const chavesGrupo = chavesDoConjunto(fluxo)
            const doGrupo = marcados.filter(m => chavesGrupo.includes(m.key))
            const agrupar = doGrupo.length >= 2
            const segmentos: ({ tipo: 'no'; step: typeof marcados[number] } | { tipo: 'grupo'; steps: typeof marcados } | { tipo: 'fantasma'; label: string })[] = []
            let grupoInserido = false
            marcados.forEach(step => {
              if (agrupar && chavesGrupo.includes(step.key)) {
                if (!grupoInserido) { segmentos.push({ tipo: 'grupo', steps: doGrupo }); grupoInserido = true }
                return
              }
              if (agrupar && step.key === 'comissaoConjunta') return
              segmentos.push({ tipo: 'no', step })
            })
            // Depois do Resultado Final aprovado, falta o Executivo/a Mesa se
            // manifestar. Três estados: nada escolhido ainda → fantasma
            // genérico "Aguard. Sanção"; Sanção/Veto ou Promulgação já
            // escolhida como caminho mas sem resultado → fantasma específico
            // daquela etapa; com resultado → nó normal, sem fantasma.
            const chaveSancaoIncompleta = CHAVES_SANCAO.find(k => fluxo[k]?.done && !fluxo[k]?.data?.resultado)
            const labelFantasmaSancao = chaveSancaoIncompleta
              ? FLUXO_DEF.find(d => d.key === chaveSancaoIncompleta)!.labelCurto
              : 'Sanção'
            const aguardandoSancao =
              fluxo['resultadoFinal']?.done &&
              fluxo['resultadoFinal']?.data?.resultado === 'aprovado' &&
              (!!chaveSancaoIncompleta || (!fluxo['sancaoVeto']?.done && !fluxo['promulgacao']?.done))
            if (aguardandoSancao) segmentos.push({ tipo: 'fantasma', label: labelFantasmaSancao })
            const ultimaChave = marcados.length ? marcados[marcados.length - 1].key : null

            // Fluxo detalhado: agrupa os mesmos segmentos por fase (ver
            // FASE_DA_CHAVE), com legenda em texto completo acima de cada
            // grupo, em vez de uma fileira só com siglas — mesma lógica da
            // tela de editar.
            function faseDoSegmento(seg: typeof segmentos[number]): string {
              if (seg.tipo === 'grupo') return 'Comissões'
              if (seg.tipo === 'fantasma') return 'Sanção'
              return FASE_DA_CHAVE[seg.step.key] || ''
            }
            const blocosFase: { fase: string; segs: typeof segmentos }[] = []
            segmentos.forEach(seg => {
              const fase = faseDoSegmento(seg)
              const ultimo = blocosFase[blocosFase.length - 1]
              if (ultimo && ultimo.fase === fase) ultimo.segs.push(seg)
              else blocosFase.push({ fase, segs: [seg] })
            })

            // Resumo de 4 marcos grandes (visão padrão, tipo rastreamento de
            // encomenda) — calculado direto do fluxo, sem depender da ordem
            // dos segmentos.
            const marcoProtocolo = !!fluxo['protocolado']?.done
            // Só conta como "feito" quando a fase de comissões está de fato
            // concluída (aprovado por todas as que precisam, ou reprovado
            // por alguma) — não basta a primeira comissão ter sido marcada,
            // senão o marco acende verde com o processo ainda em andamento.
            const marcoComissoes = todasComissoesAprovadas || algumaComissaoReprovada
            const marcoVotacao = !!fluxo['resultadoFinal']?.done
            const marcoSancao = (fluxo['sancaoVeto']?.done && !!fluxo['sancaoVeto']?.data?.resultado)
              || (fluxo['promulgacao']?.done && !!fluxo['promulgacao']?.data?.resultado)
            const marcosBase: MarcoItem[] = [
              { label: 'Protocolo', feito: marcoProtocolo, data: fluxo['protocolado']?.doneAt },
              { label: algumaComissaoReprovada ? 'Reprovado pelas comissões' : 'Aprovado pelas comissões', feito: marcoComissoes, data: undefined },
              { label: 'Votado em plenário', feito: marcoVotacao, data: fluxo['resultadoFinal']?.doneAt },
              { label: fluxo['promulgacao']?.data?.resultado === 'promulgado' ? 'Promulgado'
                  : fluxo['sancaoVeto']?.data?.resultado === 'vetado' ? 'Vetado' : 'Sancionado',
                feito: marcoSancao, data: fluxo['sancaoVeto']?.doneAt || fluxo['promulgacao']?.doneAt },
            ]
            // Situações especiais (dispensa de parecer/interstício, pedido de
            // vista/adiamento) — só aparecem no resumo quando acontecem,
            // encaixadas entre "comissões" e "votação" (é sempre nesse
            // intervalo que elas ocorrem na prática), ordenadas pela própria
            // data quando há mais de uma. Mostram o nome de quem solicitou.
            const situacoesEspeciais: MarcoItem[] = SITUACOES_ESPECIAIS_DEF
              .filter(s => fluxo[s.key]?.done)
              .map(s => ({
                label: s.label, feito: true, data: fluxo[s.key]?.doneAt,
                tipo: 'especial' as const, nome: fluxo[s.key]?.data?.nome1,
              }))
              .sort((a, b) => (a.data || '').localeCompare(b.data || ''))
            const marcos = [marcosBase[0], marcosBase[1], ...situacoesEspeciais, marcosBase[2], marcosBase[3]]

            const renderNo = (step: typeof marcados[number]) => {
              const isLast = step.key === ultimaChave
              // Sanção/Veto (e outras etapas de resultado fora do cálculo geral
              // do fluxo) precisam da própria cor: sem isso, um Veto marcado
              // depois do Resultado Final aprovado apareceria verde do mesmo
              // jeito, porque o gráfico já estava "verde" globalmente.
              const negativoLocal = !!step.data?.resultado && NEGATIVOS.has(step.data.resultado)
              // Retirado de Pauta é sempre laranja, a mesma cor do status
              // "Retirado" — independe do resto do fluxo estar verde/vermelho/azul.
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
                  {/* "Com. 1/2/3" some quando o nó já mostra o nome completo
                      da comissão embaixo — o número da coluna é só um rótulo
                      técnico, não identifica a comissão pra quem lê. */}
                  {!step.data?.comissaoNome && (
                    <p className={`text-xs font-semibold mt-1 text-center leading-tight px-1 ${
                      isRetirado ? 'text-orange-600' :
                      negativoLocal || graficoCor === 'vermelho' ? 'text-red-700' :
                      (graficoCor === 'normal' && (isLast || comissaoPendente)) ? 'text-blue-600' :
                      'text-gray-700'
                    }`}>{step.labelCurto}</p>
                  )}
                  <p className="text-xs text-gray-400 text-center mt-0.5">{fmtFluxoData(step.doneAt)}</p>
                  {/* Nome completo da comissão, sem a sigla na frente (a
                      sigla sozinha não diz nada pra quem não conhece o
                      sistema — só o nome completo já basta aqui). Esse nó só
                      aparece no fluxo detalhado (agrupado por fase), onde
                      cada fase tem sua própria altura de linha e o nome
                      quebrando em 2-3 linhas não distorce as fases vizinhas. */}
                  {step.data?.comissaoNome && (
                    <span className="mt-1 text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-medium text-center leading-snug break-words">
                      {step.data.comissaoNome.includes(' — ') ? step.data.comissaoNome.split(' — ').slice(1).join(' — ') : step.data.comissaoNome}
                    </span>
                  )}
                  {/* Nas comissões e no Resultado Final a cor da bolinha já é o
                      veredito (verde = aprovado, vermelho = reprovado), então o
                      texto embaixo do nó fica redundante ali. */}
                  {step.data?.resultado && !PILL_RESULTADO_OCULTA.has(step.key) && (
                    <span className={`mt-1 text-xs px-1.5 py-0.5 rounded font-semibold text-center ${NEGATIVOS.has(step.data.resultado) ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                      {labelResultadoCurto(step.key, step.data.resultado)}
                    </span>
                  )}
                  {step.data?.numero && (
                    <span className="mt-1 text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded text-center leading-snug break-words">
                      {step.data.emendaTipo ? `${step.data.emendaTipo} ` : ''}{step.data.numero}{step.data.ano ? `/${step.data.ano}` : ''}
                    </span>
                  )}
                  {/* Comissão Especial não mostra o nome do relator aqui —
                      "C. Esp." + a data já bastam, o nome de 1 membro só
                      não identifica a comissão toda. */}
                  {step.data?.nome1 && !step.data?.comissaoNome && !step.data?.numero && step.key !== 'comissaoEspecial' && (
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

            // Bolinha tracejada azul indicando a próxima etapa esperada, ainda
            // não marcada — só indicativo visual, não é clicável. Largura
            // maior que os outros nós porque "Sanção/Veto" não cabe numa
            // linha só nos 56px padrão; "Aguardando" fica numa legenda curta
            // separada, em vez de grudada no nome.
            const renderNoFantasma = (label: string) => (
              <div className="flex flex-col items-center flex-shrink-0" style={{ width: '84px' }}>
                <div className="w-5 h-5 rounded-full border-2 border-dashed border-blue-400 bg-blue-50" />
                <p className="text-[9px] font-bold mt-1 text-center leading-tight text-blue-400 uppercase tracking-wide">Aguardando</p>
                <p className="text-xs font-semibold text-center leading-tight px-1 text-blue-500">{label}</p>
              </div>
            )

            return (
              <div key={item.id}
                className={`rounded-xl border-2 transition-all ${sel ? 'border-blue-400 bg-blue-50' : 'border-blue-200 bg-white hover:border-blue-300'}`}>
                {/* Cabeçalho do card */}
                <div className="flex items-start gap-3 p-4 cursor-pointer"
                  onClick={() => { if (podeAbrirEdicao) router.push(`/dashboard/segov/${item.id}/editar`) }}>
                  <div onClick={e => e.stopPropagation()} className="mt-0.5 flex-shrink-0">
                    <input type="checkbox" checked={sel} onChange={() => toggleItem(item.id)}
                      className="w-4 h-4 accent-red-800 cursor-pointer" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {/* Linha 1: tipo, número, status, datas */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs bg-red-100 text-red-800 rounded px-1.5 py-0.5 font-medium">{item.tipo}</span>
                      <span className="font-bold text-gray-800">{item.numero}/{item.ano}</span>
                      <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${STATUS_COR[item.status] || 'bg-gray-100 text-gray-700'}`}>
                        {item.status}
                      </span>
                      {item.regimeTramitacao && item.regimeTramitacao !== 'ordinaria' && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${item.regimeTramitacao.startsWith('urgencia') ? 'bg-orange-100 text-orange-700' : 'bg-purple-100 text-purple-700'}`}>
                          {rotuloRegime(item.regimeTramitacao)}
                        </span>
                      )}
                      {(() => {
                        if (['Aprovado', 'Rejeitado', 'Arquivado', 'Retirado', 'Sancionado', 'Promulgado'].includes(item.status)) return null
                        const prazo = calcularPrazo(item.regimeTramitacao, item.prazoInicio, item.prazoDias)
                        if (!prazo) return null
                        const cor = prazo.situacao === 'vencido' ? 'text-red-600' : prazo.situacao === 'vence_hoje' ? 'text-yellow-600' : 'text-gray-500'
                        return <span className={`text-xs font-semibold ${cor}`}>{textoPrazo(prazo)}</span>
                      })()}
                      {pautadoDoneAt && (
                        <span className="text-xs text-gray-400">Pautado: {new Date(pautadoDoneAt).toLocaleDateString('pt-BR')}</span>
                      )}
                      {diasProcessoConcluido !== null ? (
                        <span className="text-xs font-bold text-green-700">
                          Concluído em {diasProcessoConcluido} dias
                        </span>
                      ) : diasAberto !== null && (
                        <span className={`text-xs font-bold ${diasAberto > 30 ? 'text-red-600' : diasAberto > 15 ? 'text-yellow-600' : 'text-green-600'}`}>
                          {diasAberto} dias em aberto
                        </span>
                      )}
                    </div>
                    {/* Ementa */}
                    <p className="text-sm text-gray-600 mt-1.5 leading-snug">{item.ementa}</p>
                    {/* Autores */}
                    {(() => {
                      const autores = resolverAutores(item.vereador, item.autorNome, vereadores)
                      if (!autores.length) return null
                      return (
                        <div className="mt-1.5 flex flex-wrap gap-1.5 items-center">
                          <span className="text-xs font-semibold text-gray-400">
                            {autores.length} autor{autores.length > 1 ? 'es' : ''}:
                          </span>
                          {autores.map((a, i) => (
                            <span key={i} className={`text-xs font-medium px-2 py-0.5 rounded ${
                              a.ativo ? 'text-indigo-700 bg-indigo-50' : 'text-gray-500 bg-gray-100'
                            }`}>
                              {a.label}{!a.ativo && ' (inativo)'}
                            </span>
                          ))}
                        </div>
                      )
                    })()}
                  </div>
                </div>

                {/* Fluxo resumido (4 marcos grandes, padrão) ou detalhado
                    (agrupado por fase, com nome completo das comissões) —
                    alternado pelo botão na barra de filtros, vale pra todos
                    os cartões de uma vez. */}
                {marcados.length > 0 && !flowDetalhado && (
                  <div className="border-t border-blue-100 pr-4 pb-4 pt-5 cursor-pointer"
                    style={{ paddingLeft: '1cm' }}
                    onClick={() => { if (podeAbrirEdicao) router.push(`/dashboard/segov/${item.id}/editar`) }}>
                    <div className="flex items-start">
                      {marcos.map((marco, mi) => {
                        // Situação especial (dispensa/vista/adiamento) é um
                        // marco extra, roxo com ícone de relógio — some no
                        // meio dos 4 marcos fixos só quando acontece, por
                        // isso não entra na alternância de cor verde/vermelho
                        // dos outros (que reflete o resultado final).
                        const especial = marco.tipo === 'especial'
                        const anteriorEspecial = mi > 0 && marcos[mi - 1].tipo === 'especial'
                        return (
                        <div key={mi} className="flex-1 flex flex-col items-center relative">
                          {mi > 0 && (
                            <div className={`absolute top-[15px] right-1/2 w-full h-0.5 ${
                              !(marco.feito && marcos[mi - 1].feito) ? 'bg-gray-200' :
                              (especial || anteriorEspecial) ? 'bg-purple-300' :
                              graficoCor === 'vermelho' ? 'bg-red-400' : 'bg-green-400'
                            }`} />
                          )}
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center z-10 ${
                            !marco.feito ? 'bg-gray-200' :
                            especial ? 'bg-purple-500' :
                            graficoCor === 'vermelho' ? 'bg-red-500' : 'bg-green-500'
                          }`}>
                            {marco.feito && (
                              especial ? (
                                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l2.5 2.5M20 12a8 8 0 11-16 0 8 8 0 0116 0z" />
                                </svg>
                              ) : (
                                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )
                            )}
                          </div>
                          <p className={`text-xs font-medium mt-1.5 text-center leading-tight px-1 ${especial ? 'text-purple-700' : marco.feito ? 'text-gray-700' : 'text-gray-400'}`}>{marco.label}</p>
                          {marco.nome && <p className="text-[10px] text-purple-500 text-center mt-0.5 leading-tight px-1">{marco.nome}</p>}
                          {marco.data && <p className="text-xs text-gray-400 mt-0.5">{fmtFluxoData(marco.data)}</p>}
                        </div>
                        )
                      })}
                    </div>
                  </div>
                )}
                {marcados.length > 0 && flowDetalhado && (
                  <div className="border-t border-blue-100 px-4 pb-4 pt-4 overflow-x-auto cursor-pointer"
                    onClick={() => { if (podeAbrirEdicao) router.push(`/dashboard/segov/${item.id}/editar`) }}>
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
                                  renderNo(seg.step)
                                ) : seg.tipo === 'fantasma' ? (
                                  renderNoFantasma(seg.label)
                                ) : (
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
                                      {seg.steps.map(s => <div key={s.key}>{renderNo(s)}</div>)}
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
              </div>
            )
          })}
        </div>
      )}

      {/* Modal de seleção de colunas para relatório */}
      {modalRelatorio && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-[480px] max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-800">Configurar Relatório</h2>
              <button onClick={() => setModalRelatorio(false)} className="text-gray-400 hover:text-gray-600 transition">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="px-6 py-4 flex-1 overflow-y-auto space-y-4">
              {/* Formato */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Formato</p>
                <div className="flex gap-3">
                  {(['excel', 'pdf'] as const).map(f => (
                    <button key={f} onClick={() => setFormatoRelatorio(f)}
                      className={`flex-1 py-2 rounded-lg border text-sm font-medium transition ${
                        formatoRelatorio === f
                          ? 'border-red-800 bg-red-50 text-red-800'
                          : 'border-gray-200 text-gray-500 hover:border-gray-300'
                      }`}>
                      {f === 'excel' ? '📊 Excel (.xlsx)' : '📄 PDF'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Colunas — só valem no Excel; o PDF reproduz o cartão inteiro */}
              {formatoRelatorio === 'excel' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Colunas</p>
                    <div className="flex gap-3">
                      <button onClick={() => setColunasSel(new Set(COLUNAS_RELATORIO.map(c => c.key)))}
                        className="text-xs text-blue-600 hover:underline">Todas</button>
                      <button onClick={() => setColunasSel(new Set())}
                        className="text-xs text-gray-400 hover:underline">Limpar</button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {COLUNAS_RELATORIO.map(col => (
                      <label key={col.key}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-50 cursor-pointer transition">
                        <input type="checkbox" checked={colunasSel.has(col.key)}
                          onChange={() => toggleColuna(col.key)}
                          className="w-4 h-4 accent-red-800" />
                        <span className="text-sm text-gray-700">{col.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {formatoRelatorio === 'pdf' && (
                <div>
                  <p className="text-xs text-gray-500">
                    O PDF reproduz o mesmo cartão exibido na tela (número, status, ementa,
                    autores e fluxo de tramitação — {flowDetalhado ? 'detalhado' : 'resumido'},
                    igual ao botão ligado na barra de filtros), em retrato, com o Poder
                    Executivo primeiro.
                  </p>
                </div>
              )}

              <p className="text-xs text-gray-400">
                {itensParaExportar.length} item(ns) serão exportados
              </p>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
              <button onClick={() => setModalRelatorio(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition">
                Cancelar
              </button>
              <button onClick={exportar} disabled={formatoRelatorio === 'excel' && colunasSel.size === 0}
                className="px-6 py-2 rounded-lg text-sm font-semibold text-white transition disabled:opacity-50"
                style={{ background: '#8B0000' }}>
                Exportar {formatoRelatorio === 'excel' ? 'Excel' : 'PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação de exclusão em lote — pede a senha de login de novo,
          mesma checagem de /api/auth/reautenticar usada na área restrita de
          Indicações, antes de apagar de vez. */}
      {modalExcluir && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-2xl w-[420px]">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-800">Confirmar exclusão</h2>
              <button onClick={() => { setModalExcluir(false); setSenhaExcluir(''); setErroSenhaExcluir('') }}
                className="text-gray-400 hover:text-gray-600 transition">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={confirmarExclusaoComSenha} className="px-6 py-5 space-y-3">
              <p className="text-sm text-gray-600">
                Você vai excluir <strong>{selecionados.size}</strong> proposiç{selecionados.size > 1 ? 'ões' : 'ão'} — essa ação não pode ser desfeita.
                Digite sua senha de login para confirmar.
              </p>
              <PasswordInput autoFocus required value={senhaExcluir} onChange={e => setSenhaExcluir(e.target.value)}
                placeholder="Sua senha de login"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-800/30" />
              {erroSenhaExcluir && <p className="text-xs text-red-600">{erroSenhaExcluir}</p>}
              <div className="flex justify-end gap-3 pt-1">
                <button type="button" onClick={() => { setModalExcluir(false); setSenhaExcluir(''); setErroSenhaExcluir('') }}
                  className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition">
                  Cancelar
                </button>
                <button type="submit" disabled={verificandoSenha}
                  className="px-6 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 transition disabled:opacity-60">
                  {verificandoSenha ? 'Verificando...' : `Excluir ${selecionados.size} selecionado${selecionados.size > 1 ? 's' : ''}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
