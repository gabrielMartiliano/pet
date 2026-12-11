BEGIN;

-- Cria os novos enums sem alterar as tabelas clínicas.
CREATE TYPE "AccessRole" AS ENUM ('ADMIN', 'USUARIO');
CREATE TYPE "UserFunction" AS ENUM (
  'COORDENADOR',
  'SUPERVISOR',
  'ESTAGIARIO',
  'RECEPCAO'
);

-- Adiciona os campos novos temporariamente com os valores padrão.
ALTER TABLE "usuarios"
  ADD COLUMN "accessRole" "AccessRole" NOT NULL DEFAULT 'USUARIO',
  ADD COLUMN "funcoes" "UserFunction"[] NOT NULL DEFAULT ARRAY[]::"UserFunction"[];

-- Migra os papéis antigos para o novo modelo sem perder a classificação.
-- ADMIN vira perfil administrativo; os demais valores viram funções do CEPSI.
UPDATE "usuarios"
SET
  "accessRole" = CASE
    WHEN "role"::text = 'ADMIN' THEN 'ADMIN'::"AccessRole"
    ELSE 'USUARIO'::"AccessRole"
  END,
  "funcoes" = CASE "role"::text
    WHEN 'COORDENADOR' THEN ARRAY['COORDENADOR'::"UserFunction"]
    WHEN 'SUPERVISOR' THEN ARRAY['SUPERVISOR'::"UserFunction"]
    WHEN 'ESTAGIARIO' THEN ARRAY['ESTAGIARIO'::"UserFunction"]
    WHEN 'RECEPCAO' THEN ARRAY['RECEPCAO'::"UserFunction"]
    ELSE ARRAY[]::"UserFunction"[]
  END;

-- Remove a coluna e o enum antigos após a conversão de todos os usuários.
ALTER TABLE "usuarios" DROP COLUMN "role";
DROP TYPE IF EXISTS "UserRole";

CREATE INDEX "usuarios_accessRole_idx" ON "usuarios"("accessRole");

COMMIT;
