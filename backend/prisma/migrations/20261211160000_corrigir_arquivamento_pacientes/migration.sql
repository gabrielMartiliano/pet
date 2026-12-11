ALTER TABLE "pacientes"
ADD COLUMN IF NOT EXISTS "arquivadoEm" TIMESTAMP(3);

ALTER TABLE "pacientes"
ADD COLUMN IF NOT EXISTS "motivoArquivamento" TEXT;

CREATE INDEX IF NOT EXISTS "pacientes_arquivadoEm_idx"
ON "pacientes"("arquivadoEm");
