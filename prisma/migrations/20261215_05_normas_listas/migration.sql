-- Normas: assunto e vínculos entre normas (altera, revoga...).
ALTER TABLE "NormaJuridica" ADD COLUMN IF NOT EXISTS "assunto" TEXT;

DO $$
BEGIN
  IF to_regclass('public."NormaVinculo"') IS NULL THEN
    -- CreateTable
    CREATE TABLE "NormaVinculo" (
        "id" TEXT NOT NULL,
        "origemId" TEXT NOT NULL,
        "alvoId" TEXT NOT NULL,
        "ativo" TEXT NOT NULL,
        "passivo" TEXT NOT NULL,
        "criadoPor" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "NormaVinculo_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE INDEX "NormaVinculo_alvoId_idx" ON "NormaVinculo"("alvoId");

    -- CreateIndex
    CREATE UNIQUE INDEX "NormaVinculo_origemId_alvoId_ativo_key" ON "NormaVinculo"("origemId", "alvoId", "ativo");

    -- AddForeignKey
    ALTER TABLE "NormaVinculo" ADD CONSTRAINT "NormaVinculo_origemId_fkey" FOREIGN KEY ("origemId") REFERENCES "NormaJuridica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "NormaVinculo" ADD CONSTRAINT "NormaVinculo_alvoId_fkey" FOREIGN KEY ("alvoId") REFERENCES "NormaJuridica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
