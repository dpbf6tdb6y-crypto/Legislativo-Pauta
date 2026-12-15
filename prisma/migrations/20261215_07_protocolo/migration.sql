-- Protocolo numerado (número sequencial por ano). Só tabela nova; nenhum dado é copiado de outro sistema.
DO $$
BEGIN
  IF to_regclass('public."Protocolo"') IS NULL THEN
    -- CreateTable
    CREATE TABLE "Protocolo" (
        "id" TEXT NOT NULL,
        "numero" INTEGER NOT NULL,
        "ano" INTEGER NOT NULL,
        "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "tipo" TEXT,
        "assunto" TEXT NOT NULL,
        "segovId" TEXT,
        "criadoPor" TEXT,

        CONSTRAINT "Protocolo_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE INDEX "Protocolo_segovId_idx" ON "Protocolo"("segovId");

    -- CreateIndex
    CREATE UNIQUE INDEX "Protocolo_numero_ano_key" ON "Protocolo"("numero", "ano");

    -- AddForeignKey
    ALTER TABLE "Protocolo" ADD CONSTRAINT "Protocolo_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;
