-- AlterTable
ALTER TABLE "fila_espera" ADD COLUMN     "proximoContatoEm" TIMESTAMP(3),
ADD COLUMN     "responsavelNome" TEXT,
ADD COLUMN     "triagemEm" TIMESTAMP(3),
ADD COLUMN     "triagemObservacao" TEXT,
ADD COLUMN     "triagemResponsavel" TEXT;

-- AlterTable
ALTER TABLE "historico_situacao_fila" ADD COLUMN     "autorNome" TEXT,
ADD COLUMN     "campo" TEXT,
ADD COLUMN     "valorAnterior" TEXT,
ADD COLUMN     "valorNovo" TEXT;

-- AlterTable
ALTER TABLE "tentativas_contato" ADD COLUMN     "autorNome" TEXT,
ADD COLUMN     "proximoContatoEm" TIMESTAMP(3);
