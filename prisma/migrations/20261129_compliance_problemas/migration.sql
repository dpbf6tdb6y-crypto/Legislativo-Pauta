-- Compliance: origem, fase e histórico de cada problema. Só acrescenta duas tabelas.
-- CreateTable
CREATE TABLE "fin_problema" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "gravidade" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "baseLegal" TEXT NOT NULL DEFAULT '',
    "levantadoEm" TEXT NOT NULL,
    "fase" TEXT NOT NULL DEFAULT 'levantado',
    "responsavel" TEXT NOT NULL DEFAULT '',
    "prazo" TEXT NOT NULL DEFAULT '',
    "onde" TEXT NOT NULL DEFAULT '',
    "concluido" BOOLEAN NOT NULL DEFAULT false,
    "validadoPor" TEXT NOT NULL DEFAULT '',
    "resolvidoEm" TEXT NOT NULL DEFAULT '',
    "versao" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "fin_problema_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fin_problema_evento" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "problemaId" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "quem" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "de" TEXT,
    "para" TEXT NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "antes" TEXT,

    CONSTRAINT "fin_problema_evento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fin_problema_prefeituraId_fase_idx" ON "fin_problema"("prefeituraId", "fase");

-- CreateIndex
CREATE UNIQUE INDEX "fin_problema_prefeituraId_chave_key" ON "fin_problema"("prefeituraId", "chave");

-- CreateIndex
CREATE INDEX "fin_problema_evento_prefeituraId_problemaId_idx" ON "fin_problema_evento"("prefeituraId", "problemaId");

-- AddForeignKey
ALTER TABLE "fin_problema_evento" ADD CONSTRAINT "fin_problema_evento_problemaId_fkey" FOREIGN KEY ("problemaId") REFERENCES "fin_problema"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

