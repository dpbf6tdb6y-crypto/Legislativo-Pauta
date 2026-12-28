// Qualidade dos dados de um contrato e a situação de cada documento esperado. Funções puras.
import type { Conciliacao } from './conciliacao';

export type Qualidade = 'DADOS SUFICIENTES' | 'DADOS PARCIAIS' | 'DADOS INSUFICIENTES';

export function qualidadeContrato(c: {
  objeto: string; assinatura: Date | null; inicio: Date | null; fim: Date | null; valorAtual: bigint; fornecedorDoc: string; modalidade: string;
}, conc: Conciliacao, extra: { documentosLidos: number; pncpConfirmado: boolean; divergencias: number; fonteAtrasada: boolean }): { nivel: Qualidade; motivos: string[] } {
  const essenciais: string[] = [];
  if (!c.objeto || c.objeto.length < 15) essenciais.push('objeto não descrito');
  if (!c.inicio || !c.fim) essenciais.push('vigência incompleta');
  if (c.valorAtual <= 0n) essenciais.push('valor não informado');
  if (!c.fornecedorDoc) essenciais.push('fornecedor sem CNPJ');
  const motivos = [...essenciais];
  if (!c.assinatura) motivos.push('sem data de assinatura');
  if (!c.modalidade) motivos.push('sem modalidade');
  if (conc.situacao !== 'confirmada') motivos.push(conc.situacao === 'VINCULAÇÃO NÃO CONFIRMADA' ? 'vínculo com empenhos não confirmado' : 'nenhum empenho identificado');
  if (conc.cobertura === 'parcial') motivos.push('exercícios sem coleta completa de empenhos');
  if (!extra.pncpConfirmado) motivos.push('não relacionado a um registro do PNCP');
  if (!extra.documentosLidos) motivos.push('nenhum documento público lido');
  if (extra.divergencias) motivos.push(`${extra.divergencias} divergência(s) entre fontes`);
  if (extra.fonteAtrasada) motivos.push('fonte sem atualização recente');
  const nivel: Qualidade = essenciais.length >= 2 || (essenciais.length && conc.situacao !== 'confirmada') ? 'DADOS INSUFICIENTES' : motivos.length ? 'DADOS PARCIAIS' : 'DADOS SUFICIENTES';
  return { nivel, motivos };
}

export type SituacaoDocumento = 'encontrado' | 'incompleto' | 'nao_localizado' | 'nao_verificavel';
// "Comprovadamente inexistente" não está aqui de propósito: nenhuma consulta pública prova isso; só uma pessoa, com o processo na mão.
export const ROTULO_DOCUMENTO: Record<SituacaoDocumento, string> = {
  encontrado: 'Documento encontrado', incompleto: 'Publicado de forma incompleta', nao_localizado: 'Não localizado nas fontes consultadas', nao_verificavel: 'Não pode ser verificado',
};

export interface VerificacaoDocumental { item: string; situacao: SituacaoDocumento; detalhe: string }
export interface DocResumo { tipo: string; titulo: string; situacao: string; confianca: string; campos: string[] }

/** `consultado` = o PNCP foi lido para este contrato. Sem isso, a falta do documento não diz nada. */
export function verificarDocumentos(e: {
  consultado: boolean; possuiDocumento: boolean | null; docs: DocResumo[]; termos: number; direta: boolean;
}): VerificacaoDocumental[] {
  const nome = (d: DocResumo) => `${d.tipo} ${d.titulo}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const acha = (re: RegExp) => e.docs.filter((d) => re.test(nome(d)));
  const porTipo = (item: string, re: RegExp): VerificacaoDocumental => {
    const ds = acha(re);
    if (ds.length) return ds.every((d) => d.situacao === 'sem_texto' || d.situacao === 'falha')
      ? { item, situacao: 'incompleto', detalhe: `${ds.length} arquivo(s) publicado(s), mas o conteúdo não pôde ser lido` }
      : { item, situacao: 'encontrado', detalhe: ds[0].titulo || ds[0].tipo };
    return e.consultado ? { item, situacao: 'nao_localizado', detalhe: 'Pode existir no processo administrativo.' } : { item, situacao: 'nao_verificavel', detalhe: 'Contrato ainda não relacionado a uma fonte com documentos.' };
  };
  const lidos = e.docs.filter((d) => d.situacao === 'lido');
  const porCampo = (item: string, campo: string): VerificacaoDocumental => {
    const d = lidos.find((x) => x.campos.includes(campo));
    if (d) return { item, situacao: 'encontrado', detalhe: `Citado em ${d.titulo || d.tipo} (leitura automática: conferir)` };
    return lidos.length ? { item, situacao: 'nao_localizado', detalhe: `Não citado nos ${lidos.length} documento(s) lidos.` } : { item, situacao: 'nao_verificavel', detalhe: 'Nenhum documento lido.' };
  };
  const contrato = porTipo('Contrato assinado', /\bCONTRATO\b(?!.*(ADITIV|APOSTIL))/);
  if (contrato.situacao !== 'encontrado' && e.possuiDocumento) { contrato.situacao = 'encontrado'; contrato.detalhe = 'O portal da transparência informa que há documento anexado (conteúdo não lido).'; }
  return [
    contrato,
    e.termos || acha(/ADITIV|APOSTIL/).length ? porTipo('Termos aditivos', /ADITIV|APOSTIL/) : { item: 'Termos aditivos', situacao: e.consultado ? 'nao_localizado' : 'nao_verificavel', detalhe: e.consultado ? 'Nenhum termo publicado; pode não haver aditivo.' : 'Contrato ainda não relacionado a uma fonte com termos.' },
    porTipo('Edital ou aviso', /EDITAL|AVISO DE/), porTipo('Termo de referência ou projeto', /TERMO DE REFERENCIA|PROJETO BASICO|PROJETO EXECUTIVO/),
    porTipo('Estudo técnico preliminar', /ESTUDO TECNICO|\bETP\b/), porTipo('Ata de registro de preços', /\bATA\b/),
    ...(e.direta ? [porTipo('Justificativa da contratação direta', /JUSTIFICATIVA|AUTORIZACAO|RATIFICACAO|PARECER/)] : []),
    porCampo('Designação de gestor ou fiscal', 'fiscalização'), porCampo('Cláusula de garantia', 'garantia'), porCampo('Cláusula de reajuste', 'reajuste'),
  ];
}
