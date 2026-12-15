-- Desfaz a migração 20261215_07_protocolo. NÃO roda sozinho.
-- Apaga a tabela Protocolo COM os dados. Faça a cópia do banco antes.
BEGIN;
DROP TABLE IF EXISTS "Protocolo";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_07_protocolo';
COMMIT;
