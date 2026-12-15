-- Desfaz a migração 20261215_05_normas_listas. NÃO roda sozinho.
-- Apaga a tabela NormaVinculo COM os dados e a coluna assunto de NormaJuridica. Faça a cópia do banco antes.
BEGIN;
DROP TABLE IF EXISTS "NormaVinculo";
ALTER TABLE "NormaJuridica" DROP COLUMN IF EXISTS "assunto";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_05_normas_listas';
COMMIT;
