-- Desfaz a migração 20261215_01_etapas_1_a_5_sapl. NÃO roda sozinho.
-- ATENÇÃO: apaga as 11 tabelas abaixo COM os dados (pauta com cadastro, autoria, relatoria, presença, votos, anexos, reuniões, acompanhamento, normas).
-- Use só depois de voltar o programa para a versão anterior e de fazer a cópia do banco.
BEGIN;
DROP TABLE IF EXISTS "SessaoPresenca" CASCADE;
DROP TABLE IF EXISTS "VotoPlenario" CASCADE;
DROP TABLE IF EXISTS "PautaCadastro" CASCADE;
DROP TABLE IF EXISTS "SegovAutoria" CASCADE;
DROP TABLE IF EXISTS "SegovRelatoria" CASCADE;
DROP TABLE IF EXISTS "SegovAnexo" CASCADE;
DROP TABLE IF EXISTS "SegovAnexada" CASCADE;
DROP TABLE IF EXISTS "ReuniaoComissao" CASCADE;
DROP TABLE IF EXISTS "PautaReuniaoItem" CASCADE;
DROP TABLE IF EXISTS "SegovAcompanhamento" CASCADE;
DROP TABLE IF EXISTS "NormaJuridica" CASCADE;
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261215_01_etapas_1_a_5_sapl';
COMMIT;
