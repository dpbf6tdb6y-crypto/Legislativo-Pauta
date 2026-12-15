-- Frentes parlamentares e audiências públicas (só tabelas novas; nenhum dado é copiado de outro sistema).
DO $$
BEGIN
  IF to_regclass('public."FrenteParlamentar"') IS NULL THEN
    -- CreateTable
    CREATE TABLE "FrenteParlamentar" (
        "id" TEXT NOT NULL,
        "nome" TEXT NOT NULL,
        "descricao" TEXT,
        "ativa" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "FrenteParlamentar_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "FrenteMembro" (
        "id" TEXT NOT NULL,
        "frenteId" TEXT NOT NULL,
        "vereadorId" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "FrenteMembro_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "AudienciaPublica" (
        "id" TEXT NOT NULL,
        "tipo" TEXT,
        "titulo" TEXT NOT NULL,
        "data" TIMESTAMP(3) NOT NULL,
        "local" TEXT,
        "comissaoId" TEXT,
        "segovId" TEXT,
        "observacao" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "AudienciaPublica_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE UNIQUE INDEX "FrenteParlamentar_nome_key" ON "FrenteParlamentar"("nome");

    -- CreateIndex
    CREATE INDEX "FrenteMembro_vereadorId_idx" ON "FrenteMembro"("vereadorId");

    -- CreateIndex
    CREATE UNIQUE INDEX "FrenteMembro_frenteId_vereadorId_key" ON "FrenteMembro"("frenteId", "vereadorId");

    -- CreateIndex
    CREATE INDEX "AudienciaPublica_data_idx" ON "AudienciaPublica"("data");

    -- CreateIndex
    CREATE INDEX "AudienciaPublica_comissaoId_idx" ON "AudienciaPublica"("comissaoId");

    -- CreateIndex
    CREATE INDEX "AudienciaPublica_segovId_idx" ON "AudienciaPublica"("segovId");

    -- AddForeignKey
    ALTER TABLE "FrenteMembro" ADD CONSTRAINT "FrenteMembro_frenteId_fkey" FOREIGN KEY ("frenteId") REFERENCES "FrenteParlamentar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "FrenteMembro" ADD CONSTRAINT "FrenteMembro_vereadorId_fkey" FOREIGN KEY ("vereadorId") REFERENCES "Vereador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "AudienciaPublica" ADD CONSTRAINT "AudienciaPublica_comissaoId_fkey" FOREIGN KEY ("comissaoId") REFERENCES "Comissao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "AudienciaPublica" ADD CONSTRAINT "AudienciaPublica_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;
