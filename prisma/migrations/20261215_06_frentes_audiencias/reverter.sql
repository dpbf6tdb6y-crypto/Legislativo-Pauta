-- Desfaz a migração 20261215_06_frentes_audiencias. NÃO roda sozinho.
-- Apaga as tabelas FrenteMembro, FrenteParlamentar e AudienciaPublica COM os dados. Faça a cópia do banco antes.
BEGIN;
DROP TABLE IF EXISTS "FrenteMembro";
DROP TABLE IF EXISTS "FrenteParlamentar";
DROP TABLE IF EXISTS "AudienciaPublica";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_06_frentes_audiencias';
COMMIT;
