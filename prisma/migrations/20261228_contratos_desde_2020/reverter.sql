-- Desfaz a migração 20261228_contratos_desde_2020. NÃO roda sozinho.
-- Apaga só o que veio da página dos contratos e do cadastro de CNPJ; tudo pode ser coletado de novo.
BEGIN;
DROP TABLE IF EXISTS "fin_item_contrato";
DROP TABLE IF EXISTS "fin_dotacao_contrato";
DROP TABLE IF EXISTS "fin_empresa_fornecedor";
ALTER TABLE "fin_contrato_pncp" DROP COLUMN IF EXISTS "fundamento";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "valorItensInicial";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "valorItens";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "detalheLidoEm";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261228_contratos_desde_2020';
COMMIT;
