-- Configurações > Tabelas auxiliares: um segundo texto opcional por valor (ex.: forma passiva do vínculo entre normas).
ALTER TABLE "ConfigOpcao" ADD COLUMN IF NOT EXISTS "descricao2" TEXT;
