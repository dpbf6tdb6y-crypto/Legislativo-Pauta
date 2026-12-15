-- Desfaz a migração 20261215_04_proposicao_listas. NÃO roda sozinho.
-- Apaga só as três colunas novas (assunto, tipoAutor, tipoDocumento). Faça a cópia do banco antes.
BEGIN;
ALTER TABLE "SegovAnexo" DROP COLUMN IF EXISTS "tipoDocumento";
ALTER TABLE "SegovAutoria" DROP COLUMN IF EXISTS "tipoAutor";
ALTER TABLE "Segov" DROP COLUMN IF EXISTS "assunto";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_04_proposicao_listas';
COMMIT;
