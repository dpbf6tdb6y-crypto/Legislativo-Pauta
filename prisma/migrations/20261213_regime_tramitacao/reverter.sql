-- Desfaz a migração 20261213_regime_tramitacao. NÃO roda sozinho.
-- Apaga só as três colunas de regime/prazo da tabela Segov.
-- Use depois de voltar o programa para a versão anterior, e faça a cópia do banco antes.
BEGIN;
ALTER TABLE "Segov" DROP COLUMN IF EXISTS "prazoDias";
ALTER TABLE "Segov" DROP COLUMN IF EXISTS "prazoInicio";
ALTER TABLE "Segov" DROP COLUMN IF EXISTS "regimeTramitacao";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261213_regime_tramitacao';
COMMIT;
