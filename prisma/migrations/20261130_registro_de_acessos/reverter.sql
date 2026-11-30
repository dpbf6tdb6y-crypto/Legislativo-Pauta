-- Desfaz a migração 20261130_registro_de_acessos. NÃO roda sozinho.
-- Apaga somente o registro de acessos; nenhum outro dado do sistema é tocado.
-- Use depois de voltar o programa para a versão anterior, e faça a cópia do banco antes.
BEGIN;
DROP TABLE IF EXISTS "access_log_screens";
DROP TABLE IF EXISTS "access_logs";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261130_registro_de_acessos';
COMMIT;
