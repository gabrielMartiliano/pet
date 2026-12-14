-- Adiciona suporte a vários integrantes por modalidade sem remover os campos
-- legados estagiarioId/supervisorId. Os vínculos antigos continuam preservados.
ALTER TABLE "encaminhamentos_cepsi"
  ADD COLUMN "estagiariosIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "estagiariosNomesSnapshot" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "supervisoresIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN "supervisoresNomesSnapshot" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Migra os vínculos individuais existentes para as novas listas.
UPDATE "encaminhamentos_cepsi"
SET
  "estagiariosIds" = CASE WHEN "estagiarioId" IS NULL THEN ARRAY[]::INTEGER[] ELSE ARRAY["estagiarioId"] END,
  "estagiariosNomesSnapshot" = CASE WHEN "estagiarioNomeSnapshot" IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY["estagiarioNomeSnapshot"] END,
  "supervisoresIds" = CASE WHEN "supervisorId" IS NULL THEN ARRAY[]::INTEGER[] ELSE ARRAY["supervisorId"] END,
  "supervisoresNomesSnapshot" = CASE WHEN "supervisorNomeSnapshot" IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY["supervisorNomeSnapshot"] END;
