-- Compliance, tela "Hoje": parâmetros do semáforo, prazos do Tribunal de Contas, comprovação de caixa
-- e o perfil de quem abriu cada cobrança. Só acrescenta tabelas e uma coluna com valor padrão.
CREATE TABLE "fin_parametro" (
    "prefeituraId" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,
    "alteradoPor" TEXT NOT NULL,
    "alteradoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fin_parametro_pkey" PRIMARY KEY ("prefeituraId","chave")
);

CREATE TABLE "fin_prazo_tribunal" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "titulo" TEXT NOT NULL,
    "detalhe" TEXT NOT NULL DEFAULT '',
    "baseLegal" TEXT NOT NULL DEFAULT '',
    "criadoPor" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fin_prazo_tribunal_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "fin_prazo_tribunal_prefeituraId_data_idx" ON "fin_prazo_tribunal"("prefeituraId", "data");

CREATE TABLE "fin_comprovacao_caixa" (
    "id" SERIAL NOT NULL,
    "prefeituraId" TEXT NOT NULL,
    "assinatura" TEXT NOT NULL,
    "justificativa" TEXT NOT NULL,
    "por" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fin_comprovacao_caixa_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "fin_comprovacao_caixa_prefeituraId_assinatura_idx" ON "fin_comprovacao_caixa"("prefeituraId", "assinatura");

ALTER TABLE "fin_ponto_auditoria" ADD COLUMN "criadoPorPerfil" TEXT NOT NULL DEFAULT '';
