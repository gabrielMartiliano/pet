CREATE TYPE "StatusAgendamento" AS ENUM ('AGENDADO', 'CONFIRMADO', 'REALIZADO', 'FALTA', 'CANCELADO');

CREATE TABLE "agendamentos" (
  "id" UUID NOT NULL,
  "pacienteId" UUID NOT NULL,
  "encaminhamentoId" UUID NOT NULL,
  "dataInicio" TIMESTAMP(3) NOT NULL,
  "dataFim" TIMESTAMP(3) NOT NULL,
  "status" "StatusAgendamento" NOT NULL DEFAULT 'AGENDADO',
  "observacao" TEXT,
  "motivoCancelamento" TEXT,
  "estagiariosIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "estagiariosNomesSnapshot" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "supervisoresIds" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "supervisoresNomesSnapshot" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "criadoPorId" INTEGER NOT NULL,
  "criadoPorNome" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "agendamentos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "historico_agendamentos" (
  "id" UUID NOT NULL,
  "agendamentoId" UUID NOT NULL,
  "autorId" INTEGER NOT NULL,
  "autorNome" TEXT NOT NULL,
  "acao" TEXT NOT NULL,
  "valorAnterior" TEXT,
  "valorNovo" TEXT,
  "justificativa" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "historico_agendamentos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "agendamentos_dataInicio_dataFim_idx" ON "agendamentos"("dataInicio", "dataFim");
CREATE INDEX "agendamentos_status_dataInicio_idx" ON "agendamentos"("status", "dataInicio");
CREATE INDEX "agendamentos_pacienteId_dataInicio_idx" ON "agendamentos"("pacienteId", "dataInicio");
CREATE INDEX "agendamentos_encaminhamentoId_dataInicio_idx" ON "agendamentos"("encaminhamentoId", "dataInicio");
CREATE INDEX "historico_agendamentos_agendamentoId_createdAt_idx" ON "historico_agendamentos"("agendamentoId", "createdAt");
CREATE INDEX "historico_agendamentos_autorId_createdAt_idx" ON "historico_agendamentos"("autorId", "createdAt");

ALTER TABLE "agendamentos" ADD CONSTRAINT "agendamentos_pacienteId_fkey"
  FOREIGN KEY ("pacienteId") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agendamentos" ADD CONSTRAINT "agendamentos_encaminhamentoId_fkey"
  FOREIGN KEY ("encaminhamentoId") REFERENCES "encaminhamentos_cepsi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "agendamentos" ADD CONSTRAINT "agendamentos_criadoPorId_fkey"
  FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "historico_agendamentos" ADD CONSTRAINT "historico_agendamentos_agendamentoId_fkey"
  FOREIGN KEY ("agendamentoId") REFERENCES "agendamentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

