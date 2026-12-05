-- CreateEnum
CREATE TYPE "SituacaoFila" AS ENUM ('AGUARDANDO_TRIAGEM', 'TRIAGEM_REALIZADA', 'AGUARDANDO_VAGA', 'EM_ATENDIMENTO', 'ENCAMINHADO_OUTRO_SERVICO', 'DESISTIU', 'FINALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "ResultadoContato" AS ENUM ('ATENDEU', 'NAO_ATENDEU', 'RETORNAR_DEPOIS', 'DESISTIU', 'NUMERO_INVALIDO', 'OUTRO');

-- CreateTable
CREATE TABLE "fila_espera" (
    "id" UUID NOT NULL,
    "pacienteId" UUID NOT NULL,
    "dataEntrada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "situacao" "SituacaoFila" NOT NULL DEFAULT 'AGUARDANDO_TRIAGEM',
    "passouTriagem" BOOLEAN NOT NULL DEFAULT false,
    "observacao" TEXT,
    "dataSaida" TIMESTAMP(3),
    "motivoSaida" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fila_espera_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tentativas_contato" (
    "id" UUID NOT NULL,
    "filaEsperaId" UUID NOT NULL,
    "dataContato" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resultado" "ResultadoContato" NOT NULL,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tentativas_contato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historico_situacao_fila" (
    "id" UUID NOT NULL,
    "filaEsperaId" UUID NOT NULL,
    "situacao" "SituacaoFila" NOT NULL,
    "motivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historico_situacao_fila_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fila_espera_situacao_dataEntrada_idx" ON "fila_espera"("situacao", "dataEntrada");

-- CreateIndex
CREATE INDEX "fila_espera_pacienteId_idx" ON "fila_espera"("pacienteId");

-- CreateIndex
CREATE INDEX "tentativas_contato_filaEsperaId_dataContato_idx" ON "tentativas_contato"("filaEsperaId", "dataContato");

-- CreateIndex
CREATE INDEX "historico_situacao_fila_filaEsperaId_createdAt_idx" ON "historico_situacao_fila"("filaEsperaId", "createdAt");

-- AddForeignKey
ALTER TABLE "fila_espera" ADD CONSTRAINT "fila_espera_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "pacientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentativas_contato" ADD CONSTRAINT "tentativas_contato_filaEsperaId_fkey" FOREIGN KEY ("filaEsperaId") REFERENCES "fila_espera"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_situacao_fila" ADD CONSTRAINT "historico_situacao_fila_filaEsperaId_fkey" FOREIGN KEY ("filaEsperaId") REFERENCES "fila_espera"("id") ON DELETE CASCADE ON UPDATE CASCADE;
