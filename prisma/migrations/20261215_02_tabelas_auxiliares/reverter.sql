-- Desfaz a migração 20261215_02_tabelas_auxiliares. NÃO roda sozinho.
-- Apaga só a coluna descricao2 da tabela ConfigOpcao (os valores das tabelas auxiliares ficam, sem o segundo texto).
-- Use depois de voltar o programa para a versão anterior, e faça a cópia do banco antes.
BEGIN;
ALTER TABLE "ConfigOpcao" DROP COLUMN IF EXISTS "descricao2";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_02_tabelas_auxiliares';
COMMIT;
