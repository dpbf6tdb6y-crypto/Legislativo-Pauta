-- Sessão: resultado da votação escolhido na tabela auxiliar (copia o nome, para renomear depois não mudar o histórico).
DO $$
BEGIN
  IF to_regclass('public."ResultadoVotacaoItem"') IS NULL THEN
    -- CreateTable
    CREATE TABLE "ResultadoVotacaoItem" (
        "id" TEXT NOT NULL,
        "sessaoId" TEXT NOT NULL,
        "origem" TEXT NOT NULL,
        "refId" TEXT NOT NULL,
        "rodada" INTEGER NOT NULL DEFAULT 1,
        "rotulo" TEXT NOT NULL,
        "contaComo" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "ResultadoVotacaoItem_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE UNIQUE INDEX "ResultadoVotacaoItem_sessaoId_origem_refId_rodada_key" ON "ResultadoVotacaoItem"("sessaoId", "origem", "refId", "rodada");

    -- AddForeignKey
    ALTER TABLE "ResultadoVotacaoItem" ADD CONSTRAINT "ResultadoVotacaoItem_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "Sessao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END
$$;
