DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ModuloSistema') THEN
    CREATE TYPE "ModuloSistema" AS ENUM (
      'USUARIOS',
      'PERFIS',
      'PACIENTES',
      'FILA_ESPERA',
      'TRIAGENS',
      'ATENDIMENTO',
      'RESERVAS',
      'CONTATO',
      'AUDITORIA'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AcaoPermissao') THEN
    CREATE TYPE "AcaoPermissao" AS ENUM (
      'VISUALIZAR',
      'CRIAR',
      'EDITAR',
      'EXCLUIR'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "perfis_acesso" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "perfis_acesso_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "perfis_acesso_nome_key"
ON "perfis_acesso"("nome");

CREATE INDEX IF NOT EXISTS "perfis_acesso_ativo_idx"
ON "perfis_acesso"("ativo");

CREATE TABLE IF NOT EXISTS "perfil_permissoes" (
    "id" UUID NOT NULL,
    "perfilId" UUID NOT NULL,
    "modulo" "ModuloSistema" NOT NULL,
    "acao" "AcaoPermissao" NOT NULL,
    CONSTRAINT "perfil_permissoes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "perfil_permissoes_perfilId_modulo_acao_key"
ON "perfil_permissoes"("perfilId", "modulo", "acao");

CREATE INDEX IF NOT EXISTS "perfil_permissoes_modulo_acao_idx"
ON "perfil_permissoes"("modulo", "acao");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'perfil_permissoes_perfilId_fkey'
  ) THEN
    ALTER TABLE "perfil_permissoes"
    ADD CONSTRAINT "perfil_permissoes_perfilId_fkey"
    FOREIGN KEY ("perfilId") REFERENCES "perfis_acesso"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "auditoria_administrativa" (
    "id" UUID NOT NULL,
    "autorId" INTEGER NOT NULL,
    "autorNome" TEXT NOT NULL,
    "alvoTipo" TEXT NOT NULL,
    "alvoId" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "detalhes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "auditoria_administrativa_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "auditoria_administrativa_autorId_createdAt_idx"
ON "auditoria_administrativa"("autorId", "createdAt");

CREATE INDEX IF NOT EXISTS "auditoria_administrativa_alvoTipo_alvoId_createdAt_idx"
ON "auditoria_administrativa"("alvoTipo", "alvoId", "createdAt");

CREATE INDEX IF NOT EXISTS "auditoria_administrativa_createdAt_idx"
ON "auditoria_administrativa"("createdAt");

ALTER TABLE "usuarios"
ADD COLUMN IF NOT EXISTS "perfilId" UUID;

ALTER TABLE "usuarios"
ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "usuarios_perfilId_idx"
ON "usuarios"("perfilId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_perfilId_fkey'
  ) THEN
    ALTER TABLE "usuarios"
    ADD CONSTRAINT "usuarios_perfilId_fkey"
    FOREIGN KEY ("perfilId") REFERENCES "perfis_acesso"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
