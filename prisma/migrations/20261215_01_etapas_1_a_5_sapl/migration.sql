-- Atualiza o histórico de migrações com as 11 tabelas das etapas 1 a 5 do comparativo com o SAPL
-- (pauta com cadastro, autoria e relatoria, presença e votação, anexos, reunião de comissão, acompanhamento, normas).
-- Na produção essas tabelas já existem (foram criadas por "db push"): então esta migração não faz nada ali.
-- Só cria as tabelas num banco em que a primeira delas ainda não exista.
DO $$
BEGIN
  IF to_regclass('public."PautaCadastro"') IS NULL THEN
    -- CreateTable
    CREATE TABLE "SessaoPresenca" (
        "id" TEXT NOT NULL,
        "sessaoId" TEXT NOT NULL,
        "vereadorId" TEXT NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'presente',
        "justificativa" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "SessaoPresenca_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "VotoPlenario" (
        "id" TEXT NOT NULL,
        "sessaoId" TEXT NOT NULL,
        "origem" TEXT NOT NULL,
        "refId" TEXT NOT NULL,
        "rodada" INTEGER NOT NULL DEFAULT 1,
        "vereadorId" TEXT NOT NULL,
        "voto" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "VotoPlenario_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "PautaCadastro" (
        "id" TEXT NOT NULL,
        "sessaoId" TEXT NOT NULL,
        "origem" TEXT NOT NULL,
        "refId" TEXT NOT NULL,
        "secao" TEXT NOT NULL DEFAULT 'votacao',
        "ordem" INTEGER NOT NULL,
        "resultado" TEXT,
        "observacoes" TEXT,
        "aplicadoEm" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "PautaCadastro_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "SegovAutoria" (
        "id" TEXT NOT NULL,
        "segovId" TEXT NOT NULL,
        "vereadorId" TEXT NOT NULL,
        "principal" BOOLEAN NOT NULL DEFAULT false,
        "ordem" INTEGER NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "SegovAutoria_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "SegovRelatoria" (
        "id" TEXT NOT NULL,
        "segovId" TEXT NOT NULL,
        "vereadorId" TEXT NOT NULL,
        "comissao" TEXT NOT NULL,
        "designadoEm" TIMESTAMP(3) NOT NULL,
        "destituidoEm" TIMESTAMP(3),
        "motivoFim" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "SegovRelatoria_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "SegovAnexo" (
        "id" TEXT NOT NULL,
        "segovId" TEXT NOT NULL,
        "tipo" TEXT NOT NULL,
        "nome" TEXT NOT NULL,
        "bytes" INTEGER NOT NULL,
        "sha256" TEXT NOT NULL,
        "enviadoPor" TEXT NOT NULL,
        "enviadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "removidoPor" TEXT,
        "removidoEm" TIMESTAMP(3),

        CONSTRAINT "SegovAnexo_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "SegovAnexada" (
        "id" TEXT NOT NULL,
        "segovId" TEXT NOT NULL,
        "anexadaId" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "SegovAnexada_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "ReuniaoComissao" (
        "id" TEXT NOT NULL,
        "comissaoId" TEXT NOT NULL,
        "data" TIMESTAMP(3) NOT NULL,
        "hora" TEXT,
        "local" TEXT,
        "status" TEXT NOT NULL DEFAULT 'agendada',
        "observacao" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "ReuniaoComissao_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "PautaReuniaoItem" (
        "id" TEXT NOT NULL,
        "reuniaoId" TEXT NOT NULL,
        "origem" TEXT NOT NULL,
        "refId" TEXT NOT NULL,
        "ordem" INTEGER NOT NULL,
        "resultado" TEXT,
        "observacao" TEXT,

        CONSTRAINT "PautaReuniaoItem_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "SegovAcompanhamento" (
        "id" TEXT NOT NULL,
        "segovId" TEXT NOT NULL,
        "email" TEXT NOT NULL,
        "token" TEXT NOT NULL,
        "criadoPor" TEXT NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "venceEm" TIMESTAMP(3) NOT NULL,
        "avisadoEm" TIMESTAMP(3),

        CONSTRAINT "SegovAcompanhamento_pkey" PRIMARY KEY ("id")
    );

    -- CreateTable
    CREATE TABLE "NormaJuridica" (
        "id" TEXT NOT NULL,
        "tipo" TEXT NOT NULL,
        "numero" INTEGER NOT NULL,
        "ano" INTEGER NOT NULL,
        "data" TIMESTAMP(3) NOT NULL,
        "ementa" TEXT NOT NULL,
        "dataPublicacao" TIMESTAMP(3),
        "observacao" TEXT,
        "segovId" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

        CONSTRAINT "NormaJuridica_pkey" PRIMARY KEY ("id")
    );

    -- CreateIndex
    CREATE UNIQUE INDEX "SessaoPresenca_sessaoId_vereadorId_key" ON "SessaoPresenca"("sessaoId", "vereadorId");

    -- CreateIndex
    CREATE INDEX "VotoPlenario_refId_idx" ON "VotoPlenario"("refId");

    -- CreateIndex
    CREATE UNIQUE INDEX "VotoPlenario_sessaoId_origem_refId_rodada_vereadorId_key" ON "VotoPlenario"("sessaoId", "origem", "refId", "rodada", "vereadorId");

    -- CreateIndex
    CREATE INDEX "PautaCadastro_refId_idx" ON "PautaCadastro"("refId");

    -- CreateIndex
    CREATE UNIQUE INDEX "PautaCadastro_sessaoId_origem_refId_key" ON "PautaCadastro"("sessaoId", "origem", "refId");

    -- CreateIndex
    CREATE INDEX "SegovAutoria_vereadorId_idx" ON "SegovAutoria"("vereadorId");

    -- CreateIndex
    CREATE UNIQUE INDEX "SegovAutoria_segovId_vereadorId_key" ON "SegovAutoria"("segovId", "vereadorId");

    -- CreateIndex
    CREATE INDEX "SegovRelatoria_segovId_idx" ON "SegovRelatoria"("segovId");

    -- CreateIndex
    CREATE INDEX "SegovRelatoria_vereadorId_idx" ON "SegovRelatoria"("vereadorId");

    -- CreateIndex
    CREATE INDEX "SegovAnexo_segovId_idx" ON "SegovAnexo"("segovId");

    -- CreateIndex
    CREATE INDEX "SegovAnexada_anexadaId_idx" ON "SegovAnexada"("anexadaId");

    -- CreateIndex
    CREATE UNIQUE INDEX "SegovAnexada_segovId_anexadaId_key" ON "SegovAnexada"("segovId", "anexadaId");

    -- CreateIndex
    CREATE INDEX "ReuniaoComissao_comissaoId_idx" ON "ReuniaoComissao"("comissaoId");

    -- CreateIndex
    CREATE INDEX "ReuniaoComissao_data_idx" ON "ReuniaoComissao"("data");

    -- CreateIndex
    CREATE INDEX "PautaReuniaoItem_refId_idx" ON "PautaReuniaoItem"("refId");

    -- CreateIndex
    CREATE UNIQUE INDEX "PautaReuniaoItem_reuniaoId_origem_refId_key" ON "PautaReuniaoItem"("reuniaoId", "origem", "refId");

    -- CreateIndex
    CREATE UNIQUE INDEX "SegovAcompanhamento_token_key" ON "SegovAcompanhamento"("token");

    -- CreateIndex
    CREATE UNIQUE INDEX "SegovAcompanhamento_segovId_email_key" ON "SegovAcompanhamento"("segovId", "email");

    -- CreateIndex
    CREATE INDEX "NormaJuridica_segovId_idx" ON "NormaJuridica"("segovId");

    -- CreateIndex
    CREATE UNIQUE INDEX "NormaJuridica_tipo_numero_ano_key" ON "NormaJuridica"("tipo", "numero", "ano");

    -- AddForeignKey
    ALTER TABLE "SessaoPresenca" ADD CONSTRAINT "SessaoPresenca_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "Sessao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SessaoPresenca" ADD CONSTRAINT "SessaoPresenca_vereadorId_fkey" FOREIGN KEY ("vereadorId") REFERENCES "Vereador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "VotoPlenario" ADD CONSTRAINT "VotoPlenario_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "Sessao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "VotoPlenario" ADD CONSTRAINT "VotoPlenario_vereadorId_fkey" FOREIGN KEY ("vereadorId") REFERENCES "Vereador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "PautaCadastro" ADD CONSTRAINT "PautaCadastro_sessaoId_fkey" FOREIGN KEY ("sessaoId") REFERENCES "Sessao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAutoria" ADD CONSTRAINT "SegovAutoria_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAutoria" ADD CONSTRAINT "SegovAutoria_vereadorId_fkey" FOREIGN KEY ("vereadorId") REFERENCES "Vereador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovRelatoria" ADD CONSTRAINT "SegovRelatoria_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovRelatoria" ADD CONSTRAINT "SegovRelatoria_vereadorId_fkey" FOREIGN KEY ("vereadorId") REFERENCES "Vereador"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAnexo" ADD CONSTRAINT "SegovAnexo_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAnexada" ADD CONSTRAINT "SegovAnexada_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAnexada" ADD CONSTRAINT "SegovAnexada_anexadaId_fkey" FOREIGN KEY ("anexadaId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "ReuniaoComissao" ADD CONSTRAINT "ReuniaoComissao_comissaoId_fkey" FOREIGN KEY ("comissaoId") REFERENCES "Comissao"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "PautaReuniaoItem" ADD CONSTRAINT "PautaReuniaoItem_reuniaoId_fkey" FOREIGN KEY ("reuniaoId") REFERENCES "ReuniaoComissao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "SegovAcompanhamento" ADD CONSTRAINT "SegovAcompanhamento_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE CASCADE ON UPDATE CASCADE;

    -- AddForeignKey
    ALTER TABLE "NormaJuridica" ADD CONSTRAINT "NormaJuridica_segovId_fkey" FOREIGN KEY ("segovId") REFERENCES "Segov"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;
