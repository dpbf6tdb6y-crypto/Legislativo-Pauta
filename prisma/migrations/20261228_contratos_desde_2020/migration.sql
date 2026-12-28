-- Contratos desde 2020: página do contrato no portal e cadastro público das empresas. SÓ ACRESCENTA.
-- AlterTable
ALTER TABLE "fin_contrato" ADD COLUMN     "detalheLidoEm" TIMESTAMP(3),
ADD COLUMN     "valorItens" BIGINT,
ADD COLUMN     "valorItensInicial" BIGINT;

-- AlterTable
ALTER TABLE "fin_contrato_pncp" ADD COLUMN     "fundamento" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "fin_item_contrato" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "contratoId" INTEGER NOT NULL,
    "idOrigem" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "grupo" TEXT NOT NULL DEFAULT '',
    "qtdAnterior" TEXT NOT NULL,
    "qtdAtual" TEXT NOT NULL,
    "unitarioAnterior" TEXT NOT NULL,
    "unitarioAtual" TEXT NOT NULL,
    "totalAnterior" BIGINT NOT NULL,
    "totalAtual" BIGINT NOT NULL,

    CONSTRAINT "fin_item_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_dotacao_contrato" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "contratoId" INTEGER NOT NULL,
    "idOrigem" INTEGER NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "valor" BIGINT NOT NULL,
    "descricao" TEXT NOT NULL,
    "orgao" TEXT NOT NULL DEFAULT '',
    "unidade" TEXT NOT NULL DEFAULT '',
    "elemento" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "fin_dotacao_contrato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_empresa_fornecedor" (
    "prefeituraId" TEXT NOT NULL,
    "cnpj" TEXT NOT NULL,
    "nome" TEXT NOT NULL DEFAULT '',
    "abertura" TIMESTAMP(3),
    "situacao" TEXT NOT NULL DEFAULT '',
    "atividade" TEXT NOT NULL DEFAULT '',
    "capital" BIGINT,
    "socios" TEXT NOT NULL DEFAULT '[]',
    "coletadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fin_empresa_fornecedor_pkey" PRIMARY KEY ("prefeituraId","cnpj")
);

-- CreateIndex
CREATE UNIQUE INDEX "fin_item_contrato_prefeituraId_contratoId_idOrigem_key" ON "fin_item_contrato"("prefeituraId", "contratoId", "idOrigem");

-- CreateIndex
CREATE UNIQUE INDEX "fin_dotacao_contrato_prefeituraId_contratoId_idOrigem_key" ON "fin_dotacao_contrato"("prefeituraId", "contratoId", "idOrigem");

