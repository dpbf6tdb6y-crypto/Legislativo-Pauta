'use client'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import DashboardCharts from './DashboardCharts'
import FiltroSituacaoAutor, { SituacaoAutor } from '@/app/components/FiltroSituacaoAutor'
import FiltroPoder from '@/app/components/FiltroPoder'
import { siglaDoTipo, nomeDoTipo } from '@/lib/pauta-camara'
import { resolverAutores, situacaoAutores, ehPoderExecutivo } from '@/lib/vereador-match'

const STATUS_LIST = [
  'Aguardando', 'Em análise', 'Aprovado', 'Sancionado', 'Promulgado', 'Rejeitado', 'Arquivado', 'Retirado',
] as const

// Cores sóbrias por situação: um tom por grupo (tramitação, aprovação, encerramento),
// usadas só como marcador (quadradinho e barra), nunca como fundo de cartão.
const STATUS_COR: Record<string, string> = {
  'Aguardando':  '#b8902a',
  'Em análise':  '#3b5578',
  'Aprovado':    '#4f8a5b',
  'Sancionado':  '#2f6b3f',
  'Promulgado':  '#1d4a2b',
  'Rejeitado':   '#8f2a2a',
  'Arquivado':   '#8a8f98',
  'Retirado':    '#a3683a',
}

// Situações agrupadas na ordem natural da tramitação
const GRUPOS_STATUS: { titulo: string; status: string[] }[] = [
  { titulo: 'Em tramitação', status: ['Aguardando', 'Em análise'] },
  { titulo: 'Aprovadas', status: ['Aprovado', 'Sancionado', 'Promulgado'] },
  { titulo: 'Encerradas', status: ['Rejeitado', 'Arquivado', 'Retirado'] },
]

const BORDO = '#7a1f1f'

const ANO_ATUAL = new Date().getFullYear()

type Item = {
  id: string; tipo: string; numero: string; ano: number; ementa?: string | null
  status: string; vereadorId: string | null; autorNome: string | null
  vereador: { id: string; nome: string; apelido?: string | null; ativo?: boolean; poder?: string } | null
}
type Vereador = { id: string; nome: string; apelido?: string | null; ativo: boolean; poder: string }
type TipoOpcao = { id: string; nome: string }

const isExec = ehPoderExecutivo

function resultadoDe(status: string): 'aprovado' | 'rejeitado' | 'tramitando' {
  if (status === 'Aprovado' || status === 'Sancionado' || status === 'Promulgado') return 'aprovado'
  if (status === 'Rejeitado') return 'rejeitado'
  return 'tramitando'
}

export default function DashboardPage() {
  const router = useRouter()
  const [itens, setItens] = useState<Item[]>([])
  const [requerimentos, setRequerimentos] = useState<Item[]>([])
  const [vereadoresTodos, setVereadoresTodos] = useState<Vereador[]>([])
  const [tiposProposicao, setTiposProposicao] = useState<TipoOpcao[]>([])
  const [loading, setLoading] = useState(true)

  const [filtroAno, setFiltroAno] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroVereadorIds, setFiltroVereadorIds] = useState<Set<string>>(new Set())
  const [filtroMateria, setFiltroMateria] = useState<'' | 'proposicao' | 'requerimento' | 'mocao'>('')
  const [filtroStatus, setFiltroStatus] = useState('')
  const [filtroOrigem, setFiltroOrigem] = useState<'' | 'executivo' | 'legislativo'>('')
  const [painelVereadorAberto, setPainelVereadorAberto] = useState(false)
  const [filtroSituacaoAutor, setFiltroSituacaoAutor] = useState<SituacaoAutor>('ativos')
  const [nomesVereadores, setNomesVereadores] = useState<Record<string, string>>({})

  useEffect(() => {
    Promise.all([
      fetch('/api/segov').then(r => r.json()),
      fetch('/api/requerimentos').then(r => r.json()),
      fetch('/api/vereadores?ativo=false').then(r => r.json()),
      fetch('/api/config-opcoes?tipo=tipo_proposicao').then(r => r.json()),
    ]).then(([segov, req, vers, tipos]) => {
      setItens(segov)
      setRequerimentos(req)
      const legislativo = vers.filter((v: Vereador) => v.poder === 'legislativo' && !v.nome.startsWith('[Mesclado em '))
      setVereadoresTodos(legislativo)
      const nomes: Record<string, string> = {}
      legislativo.forEach((v: Vereador) => { nomes[v.id] = v.apelido || v.nome })
      setNomesVereadores(nomes)
      setTiposProposicao(tipos)
      setLoading(false)
    })
  }, [])

  const vereadoresAtivos = useMemo(() => vereadoresTodos.filter(v => v.ativo).length, [vereadoresTodos])

  const mapaVereadores = useMemo(
    () => new Map(vereadoresTodos.map(v => [v.id, v])),
    [vereadoresTodos])

  const anosDisponiveis = useMemo(() => {
    const set = new Set<number>()
    itens.forEach(i => { if (i.ano >= 2000 && i.ano <= ANO_ATUAL + 1) set.add(i.ano) })
    requerimentos.forEach(i => { if (i.ano >= 2000 && i.ano <= ANO_ATUAL + 1) set.add(i.ano) })
    return [...set].sort((a, b) => b - a)
  }, [itens, requerimentos])

  const vereadoresListados = useMemo(() => vereadoresTodos
    .filter(v => filtroSituacaoAutor === 'todos' ? true : filtroSituacaoAutor === 'ativos' ? v.ativo : !v.ativo)
    .sort((a, b) => (a.apelido || a.nome).localeCompare(b.apelido || b.nome)),
    [vereadoresTodos, filtroSituacaoAutor])

  function toggleVereador(id: string) {
    setFiltroVereadorIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function passaSituacaoAutor(i: Item) {
    if (filtroSituacaoAutor === 'todos') return true
    const autores = resolverAutores(i.vereador, i.autorNome, vereadoresTodos)
    return situacaoAutores(autores) === filtroSituacaoAutor
  }

  // Autores de uma matéria que casam com alguém cadastrado em Configurações →
  // Vereadores/Executivo. Nome solto no texto (grafia antiga, vereador de
  // mandato anterior já excluído, "Mesa Diretora") não entra.
  function autoresIds(i: Item): string[] {
    return resolverAutores(i.vereador, i.autorNome, vereadoresTodos)
      .map(a => a.vereadorId)
      .filter((id): id is string => !!id)
  }

  const passaVereador = (i: Item) =>
    filtroVereadorIds.size === 0 || autoresIds(i).some(id => filtroVereadorIds.has(id))

  const itensFiltrados = useMemo(() => itens.filter(i => {
    if (filtroMateria === 'requerimento' || filtroMateria === 'mocao') return false
    if (filtroAno && String(i.ano) !== filtroAno) return false
    if (filtroTipo && i.tipo !== filtroTipo) return false
    if (filtroStatus && i.status !== filtroStatus) return false
    if (filtroOrigem === 'executivo' && !isExec(i)) return false
    if (filtroOrigem === 'legislativo' && isExec(i)) return false
    if (!passaVereador(i)) return false
    if (!passaSituacaoAutor(i)) return false
    return true
  }), [itens, filtroAno, filtroTipo, filtroStatus, filtroOrigem, filtroMateria, filtroVereadorIds, filtroSituacaoAutor, vereadoresTodos])

  const requerimentosFiltrados = useMemo(() => requerimentos.filter(i => {
    if (filtroMateria === 'proposicao') return false
    if (filtroMateria === 'requerimento' && i.tipo !== 'REQ') return false
    if (filtroMateria === 'mocao' && i.tipo !== 'MOC') return false
    if (filtroAno && String(i.ano) !== filtroAno) return false
    if (filtroStatus && i.status !== filtroStatus) return false
    if (filtroOrigem === 'executivo' && !isExec(i)) return false
    if (filtroOrigem === 'legislativo' && isExec(i)) return false
    if (!passaVereador(i)) return false
    if (!passaSituacaoAutor(i)) return false
    return true
  }), [requerimentos, filtroAno, filtroStatus, filtroOrigem, filtroMateria, filtroVereadorIds, filtroSituacaoAutor, vereadoresTodos])

  const stats = useMemo(() => {
    const total = itensFiltrados.length
    const totalReq = requerimentosFiltrados.filter(r => r.tipo === 'REQ').length
    const totalMoc = requerimentosFiltrados.filter(r => r.tipo === 'MOC').length
    const totalGeral = total + requerimentosFiltrados.length

    const porStatus: Record<string, number> = {}
    STATUS_LIST.forEach(s => { porStatus[s] = 0 })
    itensFiltrados.forEach(item => { porStatus[item.status] = (porStatus[item.status] || 0) + 1 })

    const porStatusReq: Record<string, number> = {}
    STATUS_LIST.forEach(s => { porStatusReq[s] = 0 })
    requerimentosFiltrados.forEach(item => { porStatusReq[item.status] = (porStatusReq[item.status] || 0) + 1 })

    let aprovadoFinal = 0, rejeitadoFinal = 0, tramitando = 0
    ;[...itensFiltrados, ...requerimentosFiltrados].forEach(item => {
      const r = resultadoDe(item.status)
      if (r === 'aprovado') aprovadoFinal++
      else if (r === 'rejeitado') rejeitadoFinal++
      else tramitando++
    })
    const decididas = aprovadoFinal + rejeitadoFinal
    const taxaAprovacao = decididas > 0 ? Math.round((aprovadoFinal / decididas) * 100) : null

    const executivoItens = itensFiltrados.filter(isExec)
    const totalExecutivo = executivoItens.length

    const porVereadorMap: Record<string, { total: number; ativo: boolean; nome: string }> = {}
    function contarAutoria(item: Item) {
      if (isExec(item)) return
      autoresIds(item).forEach(id => {
        const v = mapaVereadores.get(id)
        if (!v) return
        if (!porVereadorMap[id]) porVereadorMap[id] = { total: 0, ativo: v.ativo, nome: v.apelido || v.nome }
        porVereadorMap[id].total++
      })
    }
    itensFiltrados.forEach(contarAutoria)
    requerimentosFiltrados.forEach(contarAutoria)

    const porVereador = Object.entries(porVereadorMap)
      .map(([vereadorId, v]) => ({ nome: v.nome, total: v.total, ativo: v.ativo, vereadorId }))
      .sort((a, b) => b.total - a.total)

    const execStatus: Record<string, number> = {}
    executivoItens.forEach(item => { execStatus[item.status] = (execStatus[item.status] || 0) + 1 })
    const porStatusExecutivo = Object.entries(execStatus)
      .map(([status, total]) => ({ status, total }))
      .sort((a, b) => b.total - a.total)

    const porTipoMap: Record<string, number> = {}
    // Nome por extenso no gráfico; "PL" e "Projeto de Lei Ordinária" somam juntos
    itensFiltrados.forEach(item => {
      const sigla = siglaDoTipo(item.tipo)
      const nome = sigla ? nomeDoTipo(sigla) : item.tipo
      porTipoMap[nome] = (porTipoMap[nome] || 0) + 1
    })
    const porTipo = Object.entries(porTipoMap)
      .map(([tipo, total]) => ({ tipo, total }))
      .sort((a, b) => b.total - a.total)

    // Tendência por ano, separando Executivo de Vereadores
    const porAnoMap: Record<number, { executivo: number; vereadores: number }> = {}
    function contarAno(item: Item) {
      if (item.ano < 2000 || item.ano > ANO_ATUAL + 1) return
      if (!porAnoMap[item.ano]) porAnoMap[item.ano] = { executivo: 0, vereadores: 0 }
      if (isExec(item)) porAnoMap[item.ano].executivo++
      else porAnoMap[item.ano].vereadores++
    }
    itensFiltrados.forEach(contarAno)
    requerimentosFiltrados.forEach(contarAno)
    const porAno = Object.entries(porAnoMap)
      .map(([ano, v]) => ({ ano: Number(ano), executivo: v.executivo, vereadores: v.vereadores }))
      .sort((a, b) => a.ano - b.ano)

    const proposicoes = itensFiltrados.map(item => ({
      id: item.id,
      tipo: item.tipo,
      numero: item.numero,
      ano: item.ano,
      ementa: item.ementa || '',
      status: item.status,
      autorNome: item.autorNome || null,
      vereadorNome: item.vereador ? (item.vereador.apelido || item.vereador.nome) : null,
      autorIds: autoresIds(item),
      isExec: isExec(item),
    }))

    return {
      total, totalReq, totalMoc, totalGeral, porStatus, porStatusReq,
      aprovadoFinal, rejeitadoFinal, tramitando, taxaAprovacao,
      totalExecutivo, porVereador, porStatusExecutivo, porTipo, porAno, proposicoes,
      totalRequerimentos: requerimentosFiltrados.length,
    }
  }, [itensFiltrados, requerimentosFiltrados, vereadoresTodos, mapaVereadores])

  const filtrosAtivos = !!(filtroAno || filtroTipo || filtroVereadorIds.size > 0 || filtroMateria || filtroStatus || filtroOrigem || filtroSituacaoAutor !== 'ativos')

  function limparFiltros() {
    setFiltroAno(''); setFiltroTipo(''); setFiltroVereadorIds(new Set())
    setFiltroMateria(''); setFiltroStatus(''); setFiltroOrigem(''); setFiltroSituacaoAutor('ativos')
  }

  function toggleOrigem(o: typeof filtroOrigem) {
    setFiltroOrigem(prev => prev === o ? '' : o)
  }

  const MATERIA_LABEL: Record<string, string> = { proposicao: 'Proposições', requerimento: 'Requerimentos', mocao: 'Moções' }
  const ORIGEM_LABEL: Record<string, string> = { executivo: 'Executivo', legislativo: 'Legislativo' }

  type Chip = { label: string; onRemover: () => void }
  const chips: Chip[] = []
  if (filtroAno) chips.push({ label: `Ano: ${filtroAno}`, onRemover: () => setFiltroAno('') })
  if (filtroTipo) chips.push({ label: `Tipo: ${filtroTipo}`, onRemover: () => setFiltroTipo('') })
  if (filtroMateria) chips.push({ label: `Matéria: ${MATERIA_LABEL[filtroMateria]}`, onRemover: () => setFiltroMateria('') })
  if (filtroStatus) chips.push({ label: `Status: ${filtroStatus}`, onRemover: () => setFiltroStatus('') })
  if (filtroOrigem) chips.push({ label: `Origem: ${ORIGEM_LABEL[filtroOrigem]}`, onRemover: () => setFiltroOrigem('') })
  if (filtroVereadorIds.size > 0) {
    const nomes = [...filtroVereadorIds].map(id => nomesVereadores[id] || '?').join(', ')
    chips.push({ label: `Vereador: ${nomes}`, onRemover: () => setFiltroVereadorIds(new Set()) })
  }
  if (filtroSituacaoAutor !== 'ativos') {
    chips.push({ label: `Autores: ${filtroSituacaoAutor === 'inativos' ? 'Inativos' : 'Todos'}`, onRemover: () => setFiltroSituacaoAutor('ativos') })
  }

  const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
  const totalResultado = stats.aprovadoFinal + stats.rejeitadoFinal + stats.tramitando

  return (
    <div className="p-3 md:p-4 space-y-4 text-slate-800">
      {/* Cabeçalho */}
      <header className="flex items-end justify-between gap-3 border-b border-slate-300 pb-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500">Visão geral do sistema legislativo</p>
          <h1 className="text-xl font-semibold text-slate-900 leading-tight">Dashboard</h1>
        </div>
        {loading && <span className="text-xs text-slate-400">Carregando…</span>}
      </header>

      {/* Filtros, agrupados por assunto */}
      <section className="bg-white border border-slate-200 rounded-md">
        <div className="flex flex-wrap items-stretch divide-x divide-slate-200">
          <FiltroGrupo rotulo="Período">
            <select value={filtroAno} onChange={e => setFiltroAno(e.target.value)}
              className="border border-slate-300 rounded-sm bg-white px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-slate-600">
              <option value="">Todos os anos</option>
              {anosDisponiveis.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </FiltroGrupo>

          <FiltroGrupo rotulo="Tipo de proposição">
            <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}
              className="border border-slate-300 rounded-sm bg-white px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:border-slate-600 max-w-[16rem]">
              <option value="">Todos os tipos</option>
              {tiposProposicao.map(t => <option key={t.id} value={t.nome}>{t.nome}</option>)}
            </select>
          </FiltroGrupo>

          <FiltroGrupo rotulo="Origem">
            <FiltroPoder value={filtroOrigem} onChange={setFiltroOrigem} />
          </FiltroGrupo>

          <FiltroGrupo rotulo="Autoria">
            <div className="flex items-center gap-2">
              {/* Filtro de vereador — multi-seleção com checkbox (respeita o filtro Ativos/Inativos/Todos ao lado) */}
              <div className="relative">
                <button onClick={() => setPainelVereadorAberto(v => !v)}
                  className={`border rounded-sm px-2 py-1.5 text-xs flex items-center gap-1.5 transition ${
                    filtroVereadorIds.size > 0 ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-slate-700 hover:border-slate-500'
                  }`}>
                  Vereador{filtroVereadorIds.size > 0 ? ` (${filtroVereadorIds.size})` : ''}
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {painelVereadorAberto && (
                  <div className="absolute z-20 mt-1 w-72 bg-white rounded-md shadow-lg border border-slate-200 p-2">
                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {vereadoresListados.map(v => (
                        <label key={v.id} className="flex items-center gap-2 px-1.5 py-1 rounded-sm hover:bg-slate-50 cursor-pointer text-xs">
                          <input type="checkbox" checked={filtroVereadorIds.has(v.id)} onChange={() => toggleVereador(v.id)}
                            className="w-3.5 h-3.5 accent-slate-800" />
                          <span className={v.ativo ? 'text-slate-700' : 'text-slate-400'}>{v.apelido || v.nome}{!v.ativo && ' (inativo)'}</span>
                        </label>
                      ))}
                      {vereadoresListados.length === 0 && <p className="text-xs text-slate-400 text-center py-2">Nenhum vereador</p>}
                    </div>
                    {filtroVereadorIds.size > 0 && (
                      <button onClick={() => setFiltroVereadorIds(new Set())}
                        className="w-full mt-2 text-xs text-red-700 font-medium hover:underline">
                        Limpar seleção ({filtroVereadorIds.size})
                      </button>
                    )}
                  </div>
                )}
              </div>
              <FiltroSituacaoAutor value={filtroSituacaoAutor} onChange={setFiltroSituacaoAutor} />
            </div>
          </FiltroGrupo>
        </div>

        {/* Filtros aplicados */}
        {chips.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap border-t border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 mr-1">Aplicados</span>
            {chips.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1 text-xs text-slate-700 bg-white border border-slate-300 pl-2 pr-1 py-0.5 rounded-sm">
                {c.label}
                <button onClick={c.onRemover} title="Remover filtro" className="text-slate-400 hover:text-slate-900 p-0.5 transition">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            ))}
            {filtrosAtivos && (
              <button onClick={limparFiltros} className="ml-auto text-xs text-slate-500 hover:text-red-700 underline underline-offset-2 transition">
                Limpar todos
              </button>
            )}
          </div>
        )}
      </section>

      {/* Indicadores — uma faixa única, números em destaque, sem ícones */}
      <section className="bg-white border border-slate-200 rounded-md grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-x divide-y xl:divide-y-0 divide-slate-200 overflow-hidden">
        <Indicador
          rotulo="Total de matérias" valor={stats.totalGeral} destaque
          nota="Proposições, requerimentos e moções"
          ativo={filtroMateria === ''} onClick={() => setFiltroMateria('')}
        />
        <Indicador
          rotulo="Proposições" valor={stats.total}
          nota={`${pct(stats.total, stats.totalGeral)}% do total`}
          acao="Abrir lista" onClick={() => router.push('/dashboard/segov')}
        />
        <Indicador
          rotulo="Requerimentos" valor={stats.totalReq}
          nota={`${pct(stats.totalReq, stats.totalGeral)}% do total`}
          acao="Abrir lista" onClick={() => router.push('/dashboard/requerimentos')}
        />
        <Indicador
          rotulo="Moções" valor={stats.totalMoc}
          nota={`${pct(stats.totalMoc, stats.totalGeral)}% do total`}
          acao="Abrir lista" onClick={() => router.push('/dashboard/mocoes')}
        />
        <Indicador rotulo="Vereadores ativos" valor={vereadoresAtivos} nota="Cadastro atual" />
        <div className="px-4 py-3 flex flex-col">
          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500">Taxa de aprovação</p>
          <p className="text-3xl font-semibold tabular-nums text-slate-900 leading-tight mt-1">
            {stats.taxaAprovacao !== null ? `${stats.taxaAprovacao}%` : '—'}
          </p>
          {/* Resultado final de todas as matérias */}
          <div className="mt-auto pt-2">
            <div className="flex h-1.5 w-full overflow-hidden bg-slate-100">
              <div style={{ width: `${pct(stats.aprovadoFinal, totalResultado)}%`, background: STATUS_COR['Sancionado'] }} />
              <div style={{ width: `${pct(stats.rejeitadoFinal, totalResultado)}%`, background: STATUS_COR['Rejeitado'] }} />
            </div>
            <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
              {stats.aprovadoFinal} aprovadas · {stats.rejeitadoFinal} reprovadas · {stats.tramitando} tramitando
            </p>
          </div>
        </div>
      </section>

      {/* Situação das matérias — clique numa situação para filtrar o painel todo */}
      <div className="grid grid-cols-1 xl:grid-cols-[3fr_2fr] gap-4">
        <PainelSituacao
          titulo="Proposições por situação"
          total={stats.total}
          contagem={stats.porStatus}
          grupos={GRUPOS_STATUS}
          selecionado={filtroStatus}
          onSelecionar={s => setFiltroStatus(prev => prev === s ? '' : s)}
        />
        <PainelSituacao
          titulo="Requerimentos, moções e indicações por situação"
          total={stats.totalRequerimentos}
          contagem={stats.porStatusReq}
          grupos={GRUPOS_STATUS.map(g => ({ ...g, status: g.status.filter(s => s !== 'Sancionado' && s !== 'Promulgado') }))}
          selecionado={filtroStatus}
          onSelecionar={s => setFiltroStatus(prev => prev === s ? '' : s)}
        />
      </div>

      {/* Gráficos */}
      <DashboardCharts
        porVereador={stats.porVereador}
        porStatusExecutivo={stats.porStatusExecutivo}
        totalExecutivo={stats.totalExecutivo}
        proposicoes={stats.proposicoes}
        porAno={stats.porAno}
        porTipo={stats.porTipo}
        filtroVereadorIds={filtroVereadorIds}
        onToggleVereador={toggleVereador}
        filtroOrigem={filtroOrigem}
        onToggleOrigem={toggleOrigem}
        onSetStatus={setFiltroStatus}
      />
    </div>
  )
}

function FiltroGrupo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-2 flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.14em] text-slate-500">{rotulo}</span>
      {children}
    </div>
  )
}

function Indicador({
  rotulo, valor, nota, acao, destaque = false, ativo = true, onClick,
}: {
  rotulo: string; valor: string | number; nota?: string; acao?: string
  destaque?: boolean; ativo?: boolean; onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick}
      className={`group relative px-4 py-3 text-left flex flex-col transition ${
        onClick ? 'cursor-pointer hover:bg-slate-50' : ''
      } ${!ativo ? 'opacity-50 hover:opacity-80' : ''}`}>
      {destaque && <span className="absolute left-0 top-0 h-[3px] w-full" style={{ background: BORDO }} />}
      <p className="text-[11px] uppercase tracking-[0.12em] text-slate-500">{rotulo}</p>
      <p className="text-3xl font-semibold tabular-nums leading-tight mt-1"
        style={{ color: destaque ? BORDO : '#0f172a' }}>
        {valor}
      </p>
      <div className="mt-auto pt-2 flex items-baseline justify-between gap-2">
        {nota && <p className="text-[11px] text-slate-500 truncate">{nota}</p>}
        {acao && (
          <span className="text-[11px] text-slate-400 group-hover:text-slate-800 whitespace-nowrap transition">
            {acao} →
          </span>
        )}
      </div>
    </Tag>
  )
}

function PainelSituacao({
  titulo, total, contagem, grupos, selecionado, onSelecionar,
}: {
  titulo: string; total: number; contagem: Record<string, number>
  grupos: { titulo: string; status: string[] }[]
  selecionado: string; onSelecionar: (s: string) => void
}) {
  const todos = grupos.flatMap(g => g.status)
  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
  return (
    <section className="bg-white border border-slate-200 rounded-md px-4 py-3">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
        <span className="text-[11px] text-slate-500 whitespace-nowrap">
          <span className="tabular-nums font-medium text-slate-700">{total}</span> registro(s) · clique para filtrar
        </span>
      </div>

      {/* Barra de composição */}
      <div className="flex h-2 w-full overflow-hidden bg-slate-100 mb-3">
        {todos.map(s => {
          const n = contagem[s] || 0
          if (!n) return null
          return (
            <button key={s} type="button" title={`${s}: ${n}`} onClick={() => onSelecionar(s)}
              className={`h-full transition ${selecionado && selecionado !== s ? 'opacity-30' : ''}`}
              style={{ width: `${(n / total) * 100}%`, background: STATUS_COR[s] }} />
          )
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-3">
        {grupos.map(g => {
          const soma = g.status.reduce((acc, s) => acc + (contagem[s] || 0), 0)
          return (
            <div key={g.titulo}>
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-1 mb-1">
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">{g.titulo}</span>
                <span className="text-xs font-semibold tabular-nums text-slate-800">{soma}</span>
              </div>
              <ul>
                {g.status.map(s => {
                  const n = contagem[s] || 0
                  const ativo = selecionado === s
                  return (
                    <li key={s}>
                      <button type="button" onClick={() => onSelecionar(s)}
                        className={`w-full flex items-center gap-2 px-1.5 py-1 -mx-1.5 rounded-sm text-left text-xs transition ${
                          ativo ? 'bg-slate-900 text-white'
                            : selecionado ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}>
                        <span className="w-2 h-2 flex-shrink-0" style={{ background: STATUS_COR[s] }} />
                        <span className="flex-1 truncate">{s}</span>
                        <span className={`tabular-nums w-8 text-right ${ativo ? 'text-slate-300' : 'text-slate-400'}`}>{pct(n)}%</span>
                        <span className={`tabular-nums w-7 text-right font-semibold ${n === 0 && !ativo ? 'text-slate-300' : ''}`}>{n}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </section>
  )
}
