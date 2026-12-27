-- Inteligência de contratos e despesas públicas. SÓ ACRESCENTA: tabelas novas e colunas novas com valor padrão.
-- Nenhuma tabela, coluna ou linha existente é apagada ou reescrita.
-- AlterTable
ALTER TABLE "fin_contrato" ADD COLUMN     "edital" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "execucaoFim" TIMESTAMP(3),
ADD COLUMN     "execucaoInicio" TIMESTAMP(3),
ADD COLUMN     "licitacao" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "possuiDocumento" BOOLEAN,
ADD COLUMN     "sumiuEm" TIMESTAMP(3),
ADD COLUMN     "vistoEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "fin_regra" ADD COLUMN     "versaoAprovada" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "fin_apontamento" ADD COLUMN     "cessouEm" TIMESTAMP(3),
ADD COLUMN     "confianca" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "dadosDe" TIMESTAMP(3),
ADD COLUMN     "evidencias" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "gravidade" TEXT NOT NULL DEFAULT 'atencao',
ADD COLUMN     "limitacoes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "regraVersao" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "ultimaVezEm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "fin_regra_decisao" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "versao" INTEGER NOT NULL,
    "estado" TEXT NOT NULL,
    "parametros" TEXT NOT NULL,
    "definicao" TEXT NOT NULL,
    "por" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_regra_decisao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_contrato_pncp" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "numeroControle" TEXT NOT NULL,
    "numeroCompra" TEXT NOT NULL DEFAULT '',
    "orgaoCnpj" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "sequencial" INTEGER NOT NULL,
    "numero" TEXT NOT NULL,
    "processo" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL DEFAULT '',
    "categoria" TEXT NOT NULL DEFAULT '',
    "receita" BOOLEAN NOT NULL DEFAULT false,
    "objeto" TEXT NOT NULL,
    "unidade" TEXT NOT NULL DEFAULT '',
    "fornecedorDoc" TEXT NOT NULL,
    "fornecedorNome" TEXT NOT NULL,
    "valorInicial" BIGINT NOT NULL,
    "valorGlobal" BIGINT NOT NULL,
    "valorAcumulado" BIGINT,
    "assinatura" TIMESTAMP(3),
    "inicio" TIMESTAMP(3),
    "fim" TIMESTAMP(3),
    "publicadoEm" TIMESTAMP(3),
    "atualizadoNaFonte" TIMESTAMP(3),
    "detalhesLidosDe" TIMESTAMP(3),
    "contratoId" INTEGER,
    "vinculo" TEXT NOT NULL DEFAULT 'nao_confirmado',
    "vinculoMotivo" TEXT NOT NULL DEFAULT '',
    "coletadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_contrato_pncp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_termo_contrato" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "origemRef" TEXT NOT NULL,
    "contratoPncpId" INTEGER NOT NULL,
    "numero" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "objeto" TEXT NOT NULL DEFAULT '',
    "fundamento" TEXT NOT NULL DEFAULT '',
    "acrescimoSupressao" BOOLEAN NOT NULL DEFAULT false,
    "mudaVigencia" BOOLEAN NOT NULL DEFAULT false,
    "mudaFornecedor" BOOLEAN NOT NULL DEFAULT false,
    "valorAcrescido" BIGINT,
    "valorGlobal" BIGINT,
    "prazoDias" INTEGER,
    "assinatura" TIMESTAMP(3),
    "inicio" TIMESTAMP(3),
    "fim" TIMESTAMP(3),
    "publicadoEm" TIMESTAMP(3),
    "excluido" BOOLEAN NOT NULL DEFAULT false,
    "coletadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_termo_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_item_contratacao" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "numeroCompra" TEXT NOT NULL,
    "item" INTEGER NOT NULL,
    "sequencial" INTEGER NOT NULL DEFAULT 0,
    "descricao" TEXT NOT NULL,
    "unidade" TEXT NOT NULL,
    "quantidade" TEXT NOT NULL,
    "valorUnitario" TEXT NOT NULL,
    "fornecedorDoc" TEXT NOT NULL DEFAULT '',
    "data" TIMESTAMP(3),
    "coletadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_item_contratacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_documento_publico" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "titulo" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL DEFAULT '',
    "contratoId" INTEGER,
    "contratoPncpId" INTEGER,
    "publicadoEm" TIMESTAMP(3),
    "listadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "situacao" TEXT NOT NULL DEFAULT 'listado',
    "erro" TEXT NOT NULL DEFAULT '',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "baixadoEm" TIMESTAMP(3),
    "sha256" TEXT NOT NULL DEFAULT '',
    "bytes" INTEGER NOT NULL DEFAULT 0,
    "metodo" TEXT NOT NULL DEFAULT '',
    "confianca" TEXT NOT NULL DEFAULT '',
    "paginas" TEXT NOT NULL DEFAULT '[]',
    "extracao" TEXT NOT NULL DEFAULT '[]',
    "conferidoPor" TEXT,
    "conferidoEm" TIMESTAMP(3),

    CONSTRAINT "fin_documento_publico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_alteracao" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "identificadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "coletaId" INTEGER,
    "fonte" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidadeId" TEXT NOT NULL,
    "contratoId" INTEGER,
    "tipo" TEXT NOT NULL,
    "campo" TEXT NOT NULL DEFAULT '',
    "anterior" TEXT NOT NULL DEFAULT '',
    "novo" TEXT NOT NULL DEFAULT '',
    "evidencia" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "fin_alteracao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_vinculo_decisao" (
    "prefeituraId" TEXT NOT NULL,
    "contratoId" INTEGER NOT NULL,
    "empenhoId" INTEGER NOT NULL,
    "decisao" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "por" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_vinculo_decisao_pkey" PRIMARY KEY ("prefeituraId","contratoId","empenhoId")
);

-- CreateTable
CREATE TABLE "fin_semelhanca_contrato" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "contratoAId" INTEGER NOT NULL,
    "contratoBId" INTEGER NOT NULL,
    "classificacao" TEXT NOT NULL,
    "textoBp" INTEGER NOT NULL,
    "sinais" TEXT NOT NULL DEFAULT '[]',
    "primeiraVezEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimaVezEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisao" TEXT NOT NULL DEFAULT '',
    "revisaoTexto" TEXT NOT NULL DEFAULT '',
    "revisaoPor" TEXT,
    "revisaoEm" TIMESTAMP(3),

    CONSTRAINT "fin_semelhanca_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_sancao_fornecedor" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "cadastro" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "inicio" TIMESTAMP(3),
    "fim" TIMESTAMP(3),
    "orgao" TEXT NOT NULL DEFAULT '',
    "uf" TEXT NOT NULL DEFAULT '',
    "esfera" TEXT NOT NULL DEFAULT '',
    "abrangencia" TEXT NOT NULL DEFAULT '',
    "fundamento" TEXT NOT NULL DEFAULT '',
    "processo" TEXT NOT NULL DEFAULT '',
    "coletadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sumiuEm" TIMESTAMP(3),

    CONSTRAINT "fin_sancao_fornecedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_fonte_coleta" (
    "prefeituraId" TEXT NOT NULL,
    "fonte" TEXT NOT NULL,
    "ultimaTentativa" TIMESTAMP(3),
    "ultimoSucesso" TIMESTAMP(3),
    "falhasSeguidas" INTEGER NOT NULL DEFAULT 0,
    "erro" TEXT NOT NULL DEFAULT '',
    "dadosAte" TIMESTAMP(3),
    "resumo" TEXT NOT NULL DEFAULT '{}',

    CONSTRAINT "fin_fonte_coleta_pkey" PRIMARY KEY ("prefeituraId","fonte")
);

-- CreateIndex
CREATE INDEX "fin_regra_decisao_prefeituraId_codigo_idx" ON "fin_regra_decisao"("prefeituraId", "codigo");

-- CreateIndex
CREATE INDEX "fin_contrato_pncp_prefeituraId_contratoId_idx" ON "fin_contrato_pncp"("prefeituraId", "contratoId");

-- CreateIndex
CREATE INDEX "fin_contrato_pncp_prefeituraId_fornecedorDoc_idx" ON "fin_contrato_pncp"("prefeituraId", "fornecedorDoc");

-- CreateIndex
CREATE UNIQUE INDEX "fin_contrato_pncp_prefeituraId_numeroControle_key" ON "fin_contrato_pncp"("prefeituraId", "numeroControle");

-- CreateIndex
CREATE INDEX "fin_termo_contrato_prefeituraId_contratoPncpId_idx" ON "fin_termo_contrato"("prefeituraId", "contratoPncpId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_termo_contrato_prefeituraId_fonte_origemRef_key" ON "fin_termo_contrato"("prefeituraId", "fonte", "origemRef");

-- CreateIndex
CREATE INDEX "fin_item_contratacao_prefeituraId_fornecedorDoc_idx" ON "fin_item_contratacao"("prefeituraId", "fornecedorDoc");

-- CreateIndex
CREATE UNIQUE INDEX "fin_item_contratacao_prefeituraId_numeroCompra_item_sequenc_key" ON "fin_item_contratacao"("prefeituraId", "numeroCompra", "item", "sequencial");

-- CreateIndex
CREATE INDEX "fin_documento_publico_prefeituraId_contratoId_idx" ON "fin_documento_publico"("prefeituraId", "contratoId");

-- CreateIndex
CREATE INDEX "fin_documento_publico_prefeituraId_contratoPncpId_idx" ON "fin_documento_publico"("prefeituraId", "contratoPncpId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_documento_publico_prefeituraId_url_key" ON "fin_documento_publico"("prefeituraId", "url");

-- CreateIndex
CREATE INDEX "fin_alteracao_prefeituraId_identificadaEm_idx" ON "fin_alteracao"("prefeituraId", "identificadaEm");

-- CreateIndex
CREATE INDEX "fin_alteracao_prefeituraId_contratoId_idx" ON "fin_alteracao"("prefeituraId", "contratoId");

-- CreateIndex
CREATE UNIQUE INDEX "fin_semelhanca_contrato_prefeituraId_contratoAId_contratoBI_key" ON "fin_semelhanca_contrato"("prefeituraId", "contratoAId", "contratoBId");

-- CreateIndex
CREATE INDEX "fin_sancao_fornecedor_prefeituraId_documento_idx" ON "fin_sancao_fornecedor"("prefeituraId", "documento");

-- CreateIndex
CREATE UNIQUE INDEX "fin_sancao_fornecedor_prefeituraId_cadastro_codigo_document_key" ON "fin_sancao_fornecedor"("prefeituraId", "cadastro", "codigo", "documento");

