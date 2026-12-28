import { exigirInteligencia } from '@/app/dashboard/fazenda/_componentes/ContratosBase';
import { pode } from '@/lib/financas/perfis';
import { carregarVisao, filtrarVisao, situacaoDados, type FiltroContratos } from '@/lib/financas/contratos/consultas';
import { docVisivel } from '@/lib/financas/contratos/texto';
import { planilha, respostaPlanilha } from '@/lib/financas/contratos/planilha';

export const dynamic = 'force-dynamic';

/** Planilha dos contratos com os mesmos filtros da Visão geral. A exportação fica no registro de acessos. */
export async function GET(req: Request) {
  const f = Object.fromEntries(new URL(req.url).searchParams) as FiltroContratos;
  const { s, db } = await exigirInteligencia('Contratos: exportação em Excel', JSON.stringify(f), 'contratos', 'exportar');
  const hoje = new Date(), [ls, d] = await Promise.all([carregarVisao(db, hoje), situacaoDados(db, hoje)]), veAps = pode(s.perfil, 'apontamentos');
  const sel = filtrarVisao(ls, f, hoje);
  return respostaPlanilha(planilha([
    { nome: 'Contratos', titulos: ['Contrato', 'Exercício', 'Situação', 'CNPJ', 'Fornecedor', 'Secretaria (pelos empenhos)', 'Objeto', 'Categoria', 'Modalidade', 'Processo', 'Edital', 'Assinatura', 'Início', 'Fim', 'Valor inicial', 'Valor atualizado', 'Vínculo com empenhos', 'Empenhado', 'Liquidado', 'Pago', 'Saldo contratual estimado', 'Qualidade dos dados', 'O que falta', ...(veAps ? ['Alertas em aberto'] : [])],
      linhas: sel.map(({ c, aps, qualidade }) => { const ok = c.conc.situacao === 'confirmada', x = c.conc.confirmado; return [`${c.numero}/${c.ano}`, c.ano, c.situacao, docVisivel(c.fornecedorDoc), c.fornecedorNome, c.secretaria, c.objeto, c.categoria, c.modalidade, c.processo, c.edital, c.assinatura, c.inicio, c.fim, c.valorInicial, c.valorAtual, ok ? 'confirmado' : c.conc.situacao, ok ? x.empenhado : null, ok ? x.liquidado : null, ok ? x.pago : null, ok ? c.conc.saldoContratual : null, qualidade.nivel, qualidade.motivos.join('; '), ...(veAps ? [aps.length] : [])]; }) },
    { nome: 'Sobre os dados', titulos: ['Informação', 'Valor'], linhas: [['Gerado em', hoje.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })], ['Última atualização da fonte', d.portal || 'não informada'], ['Última coleta realizada', d.coleta?.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) ?? 'nunca'], ['Empenhos de', d.de], ['Empenhos até', d.ate], ...d.limitacoes.map((l) => ['Limitação', l])] },
  ]), `contratos-${hoje.toISOString().slice(0, 10)}`);
}
