-- Regime de tramitação e prazo na proposição (tabela Segov). Só acrescenta colunas;
-- as proposições existentes ficam como "ordinaria", sem data de início de prazo.
-- Para desfazer: rodar à mão o arquivo reverter.sql desta pasta.

-- AlterTable
ALTER TABLE "Segov" ADD COLUMN "regimeTramitacao" TEXT NOT NULL DEFAULT 'ordinaria';
ALTER TABLE "Segov" ADD COLUMN "prazoInicio" TIMESTAMP(3);
ALTER TABLE "Segov" ADD COLUMN "prazoDias" INTEGER;
