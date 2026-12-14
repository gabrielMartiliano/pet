ALTER TABLE "historico_situacao_fila"
ADD COLUMN IF NOT EXISTS "autorId" INTEGER;

CREATE TABLE IF NOT EXISTS "retificacoes_triagem" (
    "id" UUID NOT NULL,
    "triagemId" UUID NOT NULL,
    "autorId" INTEGER NOT NULL,
    "autorNome" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "servicoDestinoAntes" TEXT NOT NULL,
    "motivoAntes" TEXT NOT NULL,
    "servicoDestinoDepois" TEXT NOT NULL,
    "motivoDepois" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "retificacoes_triagem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "retificacoes_triagem_triagemId_createdAt_idx"
ON "retificacoes_triagem"("triagemId", "createdAt");

CREATE INDEX IF NOT EXISTS "retificacoes_triagem_autorId_createdAt_idx"
ON "retificacoes_triagem"("autorId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'retificacoes_triagem_triagemId_fkey'
  ) THEN
    ALTER TABLE "retificacoes_triagem"
    ADD CONSTRAINT "retificacoes_triagem_triagemId_fkey"
    FOREIGN KEY ("triagemId") REFERENCES "triagens"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
