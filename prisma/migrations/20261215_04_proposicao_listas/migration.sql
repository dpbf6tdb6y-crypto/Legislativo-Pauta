-- Proposição: assunto, tipo de autor e tipo de documento escolhidos nas tabelas auxiliares. Só colunas novas e opcionais.
ALTER TABLE "Segov" ADD COLUMN IF NOT EXISTS "assunto" TEXT;
ALTER TABLE "SegovAutoria" ADD COLUMN IF NOT EXISTS "tipoAutor" TEXT;
ALTER TABLE "SegovAnexo" ADD COLUMN IF NOT EXISTS "tipoDocumento" TEXT;
