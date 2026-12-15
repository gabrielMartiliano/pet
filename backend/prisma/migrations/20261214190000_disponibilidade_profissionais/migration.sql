-- Controle de disponibilidade semanal e bloqueios pontuais dos profissionais.
CREATE TABLE "horarios_trabalho_profissional" (
  "id" UUID NOT NULL,
  "profissionalId" INTEGER NOT NULL,
  "diaSemana" INTEGER NOT NULL,
  "horaInicio" TEXT NOT NULL,
  "horaFim" TEXT NOT NULL,
  "ativo" BOOLEAN NOT NULL DEFAULT TRUE,
  "observacao" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "horarios_trabalho_profissional_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "bloqueios_agenda" (
  "id" UUID NOT NULL,
  "profissionalId" INTEGER NOT NULL,
  "dataInicio" TIMESTAMP(3) NOT NULL,
  "dataFim" TIMESTAMP(3) NOT NULL,
  "motivo" TEXT NOT NULL,
  "criadoPorId" INTEGER NOT NULL,
  "criadoPorNome" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "bloqueios_agenda_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "horarios_trabalho_profissional_profissionalId_diaSemana_horaInicio_horaFim_key"
  ON "horarios_trabalho_profissional"("profissionalId", "diaSemana", "horaInicio", "horaFim");
CREATE INDEX "horarios_trabalho_profissional_profissionalId_diaSemana_ativo_idx"
  ON "horarios_trabalho_profissional"("profissionalId", "diaSemana", "ativo");
CREATE INDEX "bloqueios_agenda_profissionalId_dataInicio_dataFim_idx"
  ON "bloqueios_agenda"("profissionalId", "dataInicio", "dataFim");
ALTER TABLE "horarios_trabalho_profissional" ADD CONSTRAINT "horarios_trabalho_profissional_profissionalId_fkey"
  FOREIGN KEY ("profissionalId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bloqueios_agenda" ADD CONSTRAINT "bloqueios_agenda_profissionalId_fkey"
  FOREIGN KEY ("profissionalId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
