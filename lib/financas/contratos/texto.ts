// Comparação de objetos de contrato por texto, feita aqui mesmo (sem serviço externo de IA):
// normaliza, tira as palavras de praxe, junta sinônimos e compara pelo peso das palavras (TF-IDF + cosseno).

export const normalizar = (s: string) =>
  (s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/** O portal cola no fim do objeto o endereço de entrega, igual em dezenas de contratos: não é o que foi contratado. */
const semEntrega = (n: string) => n.replace(/ ?ENTREGA PRODUTO LOCAL FISICO.*$/, '');

// expressões que dizem a mesma coisa viram uma palavra só
const SINONIMOS: [RegExp, string][] = [
  [/\b(APARELHOS? DE |EQUIPAMENTOS? DE )?(AR CONDICIONADOS?|ARES CONDICIONADOS|CLIMATIZACAO|CLIMATIZADORE?S?|REFRIGERACAO DE AMBIENTES?)\b/g, ' CLIMATIZACAO '],
  [/\b(HIGIENIZACAO|ASSEIO)\b/g, ' LIMPEZA '],
  [/\b(GENEROS ALIMENTICIOS|MERENDA|ALIMENTOS)\b/g, ' ALIMENTACAO '],
  [/\b(GASOLINA|DIESEL|ETANOL|COMBUSTIVEIS)\b/g, ' COMBUSTIVEL '],
  [/\b(AUTOMOVEL|AUTOMOVEIS|AUTOMOTORES?|FROTA)\b/g, ' VEICULO '],
  [/\b(REPROGRAFIA|IMPRESSORAS?|OUTSOURCING DE IMPRESSAO)\b/g, ' IMPRESSAO '],
  [/\b(SOFTWARES?|SISTEMAS? INFORMATIZADOS?|SISTEMAS? DE INFORMACAO)\b/g, ' SOFTWARE '],
  [/\b(EDIFICACAO|EDIFICACOES|EDIFICIOS?|PREDIOS?|PREDIAIS)\b/g, ' PREDIAL '],
  [/\b(FARMACOS?|REMEDIOS?)\b/g, ' MEDICAMENTO '],
  [/\b(PAVIMENTACAO|RECAPEAMENTO|ASFALTICA|ASFALTICO|ASFALTO)\b/g, ' PAVIMENTACAO '],
];

// palavras que aparecem em quase todo objeto e não dizem o que foi contratado
const PRAXE = new Set(`A O AS OS UM UMA DE DA DO DAS DOS E EM NA NO NAS NOS AO AOS PARA POR PELO PELA COM SEM QUE SE OU SOB SOBRE ATE ENTRE
CONTRATACAO CONTRATO CONTRATADA CONTRATANTE EMPRESA EMPRESAS ESPECIALIZADA ESPECIALIZADO ESPECIALIZADAS PESSOA JURIDICA PRESTACAO PRESTAR SERVICO SERVICOS
FORNECIMENTO AQUISICAO AQUISICOES COMPRA OBJETO CONSTITUI PRESENTE LICITACAO PREGAO ELETRONICO DISPENSA INEXIGIBILIDADE VISANDO ATENDER ATENDIMENTO DEMANDA DEMANDAS
NECESSIDADE NECESSIDADES MUNICIPIO MUNICIPAL MUNICIPAIS PREFEITURA NOVA LIMA MG SECRETARIA SECRETARIAS CONFORME ESPECIFICACAO ESPECIFICACOES DESCRICAO TERMO REFERENCIA EDITAL ANEXO ANEXOS
FUTURA EVENTUAL FUTURAS EVENTUAIS REGISTRO PRECO PRECOS PROCESSO ADMINISTRATIVO CONDICOES QUANTIDADES EXIGENCIAS ESTABELECIDAS CONSTANTES INCLUINDO BEM COMO DEMAIS DIVERSOS DIVERSAS
EXECUCAO REALIZACAO TIPO SEUS SUAS SEU SUA ESTE ESTA NESTE DESTE MEDIANTE REFERENTE ATRAVES UTILIZACAO USO
CHAMADA PUBLICA PROVENIENTE PROVENIENTES DIRETAMENTE AGRICULTURA FAMILIAR EMPREENDEDOR EMPREENDEDORES RURAL RURAIS ORGANIZACAO ORGANIZACOES PNAE LOCALIZADO LOCALIZADA SITUADO SITUADA`.split(/\s+/));

const singular = (w: string) =>
  w.length < 4 ? w
    : w.endsWith('OES') || w.endsWith('AES') ? `${w.slice(0, -3)}AO`
      : w.endsWith('AIS') ? `${w.slice(0, -2)}L`
        : w.endsWith('EIS') ? `${w.slice(0, -2)}L`
          : w.endsWith('ORES') ? w.slice(0, -2)
            : w.endsWith('S') && !w.endsWith('SS') ? w.slice(0, -1) : w;

export function palavras(objeto: string): string[] {
  let t = ` ${semEntrega(normalizar(objeto))} `;
  for (const [re, p] of SINONIMOS) t = t.replace(re, p);
  return [...new Set(t.split(' ').filter((w) => w.length > 2 && !PRAXE.has(w) && !/^\d+$/.test(w)).map(singular).filter((w) => !PRAXE.has(w)))];
}

export type Vetor = Map<string, number>;

/** Peso de cada palavra em cada objeto. Palavra rara no conjunto pesa mais. */
export function vetores(objetos: string[][]): Vetor[] {
  const df = new Map<string, number>();
  for (const ps of objetos) for (const p of ps) df.set(p, (df.get(p) ?? 0) + 1);
  const n = objetos.length;
  return objetos.map((ps) => {
    const v: Vetor = new Map(ps.map((p) => [p, 1 + Math.log((n + 1) / (df.get(p)! + 1))]));
    const norma = Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)) || 1;
    for (const [p, x] of v) v.set(p, x / norma);
    return v;
  });
}

/** CPF não aparece inteiro nas telas e nos arquivos da inteligência de contratos; CNPJ é público e aparece. */
export const docVisivel = (doc: string) => (/^\d{11}$/.test(doc) ? `***.${doc.slice(3, 6)}.${doc.slice(6, 9)}-**` : doc);

/** Tira CPF, e-mail e telefone de um texto publicado antes de mostrar ou gravar. */
export function mascarar(t: string): string {
  return t
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}\s?-\s?\d{2}\b/g, '***.***.***-**')
    .replace(/(\bCPF\b[^\d\n]{0,20})\d{11}\b/gi, '$1***********')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail]')
    .replace(/\(\d{2}\)\s?9?\s?\d{4}[-\s]?\d{4}\b/g, '[telefone]');
}

/** Como a confiança guardada (alta, media, baixa) aparece escrita. */
export const nivelConfianca = (c: string) => (c === 'media' ? 'média' : c);

/** 0 a 1. */
export function cosseno(a: Vetor, b: Vetor): number {
  const [m, g] = a.size <= b.size ? [a, b] : [b, a];
  let s = 0;
  for (const [p, x] of m) s += x * (g.get(p) ?? 0);
  return Math.min(1, s);
}

const CATEGORIAS: [RegExp, string][] = [
  [/\b(PUBLICIDADE|PUBLICITARI[AO]S?|PROPAGANDA|AGENCIA DE COMUNICACAO|MARKETING)\b(?!.*\bSHOW\b)/, 'Publicidade e comunicação'],
  [/\b(LOCACAO|ALUGUEL)( \w+){0,3} IMOVE/, 'Locação de imóvel'],
  [/\bLICENCAS?\b.{0,40}\bSOFTWARES?\b/, 'Tecnologia'], // licença de programa de projeto não é obra
  [/\b(OBRAS?|PAVIMENTACAO|CONSTRUCAO|REFORMA|ENGENHARIA|DRENAGEM|CONTENCAO)\b/, 'Obras e engenharia'],
  [/\b(MANUTENCAO|CONSERTO|REPARO)\b.*\b(VEICULO|FROTA|MAQUINAS PESADAS)/, 'Manutenção de veículos'],
  [/\b(MEDICAMENTO|HOSPITALAR|MEDIC[OA]S?|SAUDE|EXAMES?|ODONTOLOG)/, 'Saúde'],
  [/\b(ALIMENTACAO|REFEICO|MERENDA|GENEROS ALIMENTICIOS)/, 'Alimentação'],
  [/\b(LIMPEZA|RESIDUOS|VARRICAO|CONSERVACAO)\b/, 'Limpeza e conservação'],
  [/\b(SOFTWARE|INFORMATICA|TECNOLOGIA DA INFORMACAO|SISTEMAS?|INTERNET|LINKS?|DADOS)\b/, 'Tecnologia'],
  [/\b(TRANSPORTE|VEICULOS?|FROTA|COMBUSTIVE)/, 'Transporte e veículos'],
  [/\b(SHOW|ARTISTIC|EVENTOS?|PALCO|SONORIZACAO)/, 'Eventos e cultura'],
  [/\b(MANUTENCAO|INSTALACAO)\b/, 'Manutenção'],
  [/\b(CONSULTORIA|ASSESSORIA|CAPACITACAO|TREINAMENTO)\b/, 'Consultoria e capacitação'],
  [/\b(VIGILANCIA|SEGURANCA PATRIMONIAL|PORTARIA)\b/, 'Vigilância e portaria'],
];
/** Categoria pelo texto do objeto. Serve para agrupar na tela; não é a classificação oficial. */
export function categoria(objeto: string): string {
  const n = semEntrega(normalizar(objeto));
  return CATEGORIAS.find(([re]) => re.test(n))?.[1] ?? 'Outros';
}

/** Unidades citadas no objeto (escola, posto, bairro...). Vazio quando o texto não informa. */
export function unidadesCitadas(objeto: string): string[] {
  const n = semEntrega(normalizar(objeto));
  const out = new Set<string>();
  const re = /\b(ESCOLA MUNICIPAL|E M|CEMEI|CRECHE|UBS|UPA|HOSPITAL|POLICLINICA|CRAS|CREAS|GINASIO|TEATRO|BIBLIOTECA|BAIRRO|DISTRITO)((?: (?!E\b|PARA\b|NO\b|NA\b|COM\b|EM\b|CONFORME\b|MUNICIPIO\b|INCLUINDO\b)[A-Z0-9]+){1,4})/g;
  for (const m of n.matchAll(re)) out.add(`${m[1]}${m[2]}`.trim());
  return [...out];
}

/** Concessionária, banco e órgão público: contratar direto e sempre com o mesmo é o esperado. */
export const ehPublicaOuConcessionaria = (n: string) => /\b(COPASA|CEMIG|CORREIOS|TELEGRAFOS|CAIXA ECONOMICA|BANCO DO BRASIL|SERPRO|SERVICO FEDERAL|IMPRENSA (OFICIAL|NACIONAL)|PRODEMGE|EMPRESA MUNICIPAL|MUNICIPIO|PREFEITURA|ESTADO DE|UNIAO|SEBRAE|SENAI|SENAC|SESC|SESI|EMATER|FUNDACAO HOSPITALAR|INTERMUNICIPAL|CONSORCIO (PUBLICO|DE SAUDE))\b/.test(normalizar(n));
