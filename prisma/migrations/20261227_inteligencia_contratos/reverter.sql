-- Desfaz a migração 20261227_inteligencia_contratos. NÃO roda sozinho.
-- ATENÇÃO: apaga as tabelas novas COM os dados (PNCP, termos, documentos, histórico de alterações, semelhanças, sanções).
-- Use depois de voltar o programa para a versão anterior e de fazer a cópia do banco.
BEGIN;
DROP TABLE IF EXISTS "fin_regra_decisao";
DROP TABLE IF EXISTS "fin_contrato_pncp";
DROP TABLE IF EXISTS "fin_termo_contrato";
DROP TABLE IF EXISTS "fin_item_contratacao";
DROP TABLE IF EXISTS "fin_documento_publico";
DROP TABLE IF EXISTS "fin_alteracao";
DROP TABLE IF EXISTS "fin_vinculo_decisao";
DROP TABLE IF EXISTS "fin_semelhanca_contrato";
DROP TABLE IF EXISTS "fin_sancao_fornecedor";
DROP TABLE IF EXISTS "fin_fonte_coleta";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "edital";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "execucaoFim";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "execucaoInicio";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "licitacao";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "possuiDocumento";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "sumiuEm";
ALTER TABLE "fin_contrato" DROP COLUMN IF EXISTS "vistoEm";
ALTER TABLE "fin_regra" DROP COLUMN IF EXISTS "versaoAprovada";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "cessouEm";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "confianca";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "dadosDe";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "evidencias";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "gravidade";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "limitacoes";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "regraVersao";
ALTER TABLE "fin_apontamento" DROP COLUMN IF EXISTS "ultimaVezEm";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261227_inteligencia_contratos';
COMMIT;
