-- Desfaz a migração 20261215_03_resultado_votacao_item. NÃO roda sozinho.
-- Apaga a tabela ResultadoVotacaoItem COM os dados. Faça a cópia do banco antes.
BEGIN;
DROP TABLE IF EXISTS "ResultadoVotacaoItem";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_03_resultado_votacao_item';
COMMIT;
