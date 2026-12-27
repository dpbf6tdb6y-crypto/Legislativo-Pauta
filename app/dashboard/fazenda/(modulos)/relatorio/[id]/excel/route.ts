import { exigir } from '@/lib/financas/auth';
import { lerRelatorio } from '@/lib/financas/auditoria/relatorio';
import { planilha, respostaPlanilha } from '@/lib/financas/contratos/planilha';

export const dynamic = 'force-dynamic';

/** O relatório guardado, em planilha: sai do conteúdo gravado, sem recalcular nada. */
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const { db } = await exigir('apontamentos', 'Relatório de auditoria', { detalhe: `#${params.id} em Excel`, acao: 'exportar' });
  const r = await db.relatorioAuditoria.findFirst({ where: { id: Number(params.id) || 0 } });
  if (!r) return new Response('Relatório não encontrado', { status: 404 });
  const { conteudo: c, integro } = lerRelatorio(r), dia = (s: string | null) => (s ? new Date(s) : null);
  return respostaPlanilha(planilha([
    { nome: 'Relatório', titulos: ['Informação', 'Valor'], linhas: [['Número', r.id], ['Município', c.municipio ?? ''], ['Gerado em', new Date(c.geradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })], ['Gerado por', c.geradoPor], ['SHA-256', r.sha256], ['Conteúdo confere com o SHA-256', integro ? 'sim' : 'NÃO'], ...c.fontes.map((f) => [`Fonte: ${f.nome}`, f.baixadoEm ? new Date(f.baixadoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'nunca coletada']), ...c.limitacoes.map((l) => ['Limitação', l])] },
    { nome: 'Regras', titulos: ['Código', 'Regra', 'Versão', 'Estado', 'Situação', 'Achados', 'Base legal', 'Recomendação', 'Observação'], linhas: c.itens.map((i) => [i.codigo, i.titulo, i.versao ?? 1, i.estadoRegra, i.situacao, i.totalAchados, i.baseLegal, i.recomendacao, i.observacao]) },
    { nome: 'Apontamentos', titulos: ['Nº', 'Regra', 'Versão', 'Gravidade', 'Confiança', 'Descrição', 'Base legal', 'Evidências', 'Limitações', 'Identificado em', 'Dados de', 'Classificação', 'Fase', 'Responsável', 'Prazo', 'Providências'],
      linhas: (c.listaApontamentos ?? []).map((a) => [a.id, a.regra, a.versao, a.gravidade, a.confianca, a.resumo, a.baseLegal, a.evidencias.map((e) => `${e.rotulo}: ${e.valor} (${e.fonte})`).join('\n'), a.limitacoes, dia(a.identificadoEm), dia(a.dadosDe), a.status, a.fase, a.responsavel, a.prazo.split('-').reverse().join('/'), a.providencias.map((p) => `${p.data} ${p.quem}: ${p.texto}`).join('\n')]) },
  ]), `relatorio-auditoria-${r.id}`);
}
