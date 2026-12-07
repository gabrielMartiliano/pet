-- CreateTable
CREATE TABLE "triagens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "filaEsperaId" UUID NOT NULL,
    "dataTriagem" TIMESTAMP(3) NOT NULL,
    "responsavel" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "destino" TEXT,
    "modalidade" TEXT,
    "estagiario" TEXT,
    "supervisor" TEXT,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "triagens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "triagens_filaEsperaId_dataTriagem_idx" ON "triagens"("filaEsperaId", "dataTriagem" DESC);

-- CreateIndex
CREATE INDEX "triagens_resultado_dataTriagem_idx" ON "triagens"("resultado", "dataTriagem" DESC);

-- CreateIndex
CREATE INDEX "fila_espera_passouTriagem_idx" ON "fila_espera"("passouTriagem");

-- AddForeignKey
ALTER TABLE "triagens" ADD CONSTRAINT "triagens_filaEsperaId_fkey" FOREIGN KEY ("filaEsperaId") REFERENCES "fila_espera"("id") ON DELETE CASCADE ON UPDATE CASCADE;
