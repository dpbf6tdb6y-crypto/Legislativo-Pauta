-- Registro de acessos: só cria duas tabelas novas. Nenhuma tabela existente é alterada.
-- Para desfazer: rodar à mão o arquivo reverter.sql desta pasta (apaga apenas o registro de acessos).

-- CreateTable
CREATE TABLE "access_logs" (
    "id" TEXT NOT NULL,
    "sessionKey" TEXT NOT NULL,
    "openKey" TEXT,
    "userId" TEXT,
    "userName" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "loginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "logoutAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "outcome" TEXT NOT NULL DEFAULT 'em_uso',
    "origin" TEXT NOT NULL DEFAULT 'login',
    "ip" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_log_screens" (
    "id" SERIAL NOT NULL,
    "accessLogId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "screen" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_log_screens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "access_logs_openKey_key" ON "access_logs"("openKey");

-- CreateIndex
CREATE INDEX "access_logs_loginAt_idx" ON "access_logs"("loginAt");

-- CreateIndex
CREATE INDEX "access_logs_sessionKey_idx" ON "access_logs"("sessionKey");

-- CreateIndex
CREATE INDEX "access_logs_outcome_lastSeenAt_idx" ON "access_logs"("outcome", "lastSeenAt");

-- CreateIndex
CREATE INDEX "access_log_screens_accessLogId_id_idx" ON "access_log_screens"("accessLogId", "id");

-- AddForeignKey
ALTER TABLE "access_log_screens" ADD CONSTRAINT "access_log_screens_accessLogId_fkey" FOREIGN KEY ("accessLogId") REFERENCES "access_logs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

