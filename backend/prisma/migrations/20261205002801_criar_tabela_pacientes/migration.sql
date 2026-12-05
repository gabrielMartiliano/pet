-- CreateTable
CREATE TABLE "pacientes" (
    "id" UUID NOT NULL,
    "nomeCompleto" TEXT NOT NULL,
    "nomeSocial" TEXT,
    "cpf" TEXT NOT NULL,
    "rg" TEXT,
    "dataNascimento" TIMESTAMP(3) NOT NULL,
    "genero" TEXT,
    "telefoneCelular" TEXT,
    "email" TEXT,
    "perfilSocial" TEXT,
    "racaEtnia" TEXT,
    "estadoCivil" TEXT,
    "escolaridade" TEXT,
    "numeroFilhos" INTEGER,
    "nomeResponsavel" TEXT,
    "telefoneResponsavel" TEXT,
    "contatoRedeApoio" TEXT,
    "envioDocumentos" TEXT,
    "cep" TEXT,
    "logradouro" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "cidade" TEXT,
    "estado" TEXT,
    "demanda" TEXT,
    "descricaoQueixa" TEXT,
    "tipoAtendimento" TEXT,
    "necessidadesEspecificas" TEXT,
    "dataAdmissao" TIMESTAMP(3),
    "disponibilidadeHorario" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AGUARDANDO_TRIAGEM',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pacientes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pacientes_cpf_key" ON "pacientes"("cpf");

-- CreateIndex
CREATE INDEX "pacientes_nomeCompleto_idx" ON "pacientes"("nomeCompleto");

-- CreateIndex
CREATE INDEX "pacientes_status_idx" ON "pacientes"("status");

-- CreateIndex
CREATE INDEX "pacientes_telefoneCelular_idx" ON "pacientes"("telefoneCelular");
