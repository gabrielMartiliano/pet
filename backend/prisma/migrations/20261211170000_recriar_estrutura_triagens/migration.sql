
BEGIN;

-- Verifica se já existem encaminhamentos.
-- Se houver dados, interrompe para evitar exclusão não autorizada.
DO $$
DECLARE
    possui_registros BOOLEAN;
BEGIN
    IF to_regclass('public.encaminhamentos_cepsi') IS NOT NULL THEN
        EXECUTE
            'SELECT EXISTS (SELECT 1 FROM public.encaminhamentos_cepsi LIMIT 1)'
        INTO possui_registros;

        IF possui_registros THEN
            RAISE EXCEPTION
                'A tabela encaminhamentos_cepsi possui registros. Migração interrompida para preservar os dados.';
        END IF;

        DROP TABLE public.encaminhamentos_cepsi;
    END IF;
END $$;

-- Remove a estrutura antiga de triagens.
-- Isso também remove o único registro antigo autorizado para exclusão.
DROP TABLE IF EXISTS public.triagens;

-- Remove os tipos antigos, se existirem e não tiverem outras dependências.
DROP TYPE IF EXISTS public."SituacaoEncaminhamentoCEPSI";
DROP TYPE IF EXISTS public."ModalidadeCEPSI";
DROP TYPE IF EXISTS public."ResultadoTriagem";

-- Enums conforme schema.prisma.
CREATE TYPE public."ResultadoTriagem" AS ENUM (
    'PERMANECE_CEPSI',
    'ENCAMINHAMENTO_EXTERNO'
);

CREATE TYPE public."ModalidadeCEPSI" AS ENUM (
    'AVALIACAO_PSICOLOGICA',
    'PSICOTERAPIA_INDIVIDUAL',
    'PSICOTERAPIA_GRUPO'
);

CREATE TYPE public."SituacaoEncaminhamentoCEPSI" AS ENUM (
    'AGUARDANDO_VAGA',
    'AGUARDANDO_ATENDIMENTO',
    'EM_ATENDIMENTO',
    'FINALIZADO',
    'CANCELADO'
);

-- Nova tabela de triagens.
CREATE TABLE public.triagens (
    id UUID NOT NULL,
    "filaEsperaId" UUID NOT NULL,
    "dataTriagem" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responsavelId" INTEGER NOT NULL,
    "responsavelNome" TEXT NOT NULL,
    resultado public."ResultadoTriagem" NOT NULL,
    "servicoDestino" TEXT,
    "motivoEncaminhamento" TEXT,
    observacao TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT triagens_pkey PRIMARY KEY (id),

    CONSTRAINT triagens_filaEsperaId_fkey
        FOREIGN KEY ("filaEsperaId")
        REFERENCES public.fila_espera(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT triagens_responsavelId_fkey
        FOREIGN KEY ("responsavelId")
        REFERENCES public.usuarios(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX triagens_filaEsperaId_dataTriagem_idx
ON public.triagens("filaEsperaId", "dataTriagem");

CREATE INDEX triagens_responsavelId_dataTriagem_idx
ON public.triagens("responsavelId", "dataTriagem");

-- Nova tabela para modalidades e designação de equipe.
CREATE TABLE public.encaminhamentos_cepsi (
    id UUID NOT NULL,
    "triagemId" UUID NOT NULL,
    modalidade public."ModalidadeCEPSI" NOT NULL,
    situacao public."SituacaoEncaminhamentoCEPSI"
        NOT NULL DEFAULT 'AGUARDANDO_VAGA',
    "estagiarioId" INTEGER,
    "estagiarioNomeSnapshot" TEXT,
    "supervisorId" INTEGER,
    "supervisorNomeSnapshot" TEXT,
    observacao TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT encaminhamentos_cepsi_pkey PRIMARY KEY (id),

    CONSTRAINT encaminhamentos_cepsi_triagemId_fkey
        FOREIGN KEY ("triagemId")
        REFERENCES public.triagens(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT encaminhamentos_cepsi_estagiarioId_fkey
        FOREIGN KEY ("estagiarioId")
        REFERENCES public.usuarios(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    CONSTRAINT encaminhamentos_cepsi_supervisorId_fkey
        FOREIGN KEY ("supervisorId")
        REFERENCES public.usuarios(id)
        ON DELETE SET NULL
        ON UPDATE CASCADE,

    CONSTRAINT encaminhamentos_cepsi_triagemId_modalidade_key
        UNIQUE ("triagemId", modalidade)
);

CREATE INDEX encaminhamentos_cepsi_modalidade_situacao_idx
ON public.encaminhamentos_cepsi(modalidade, situacao);

CREATE INDEX encaminhamentos_cepsi_estagiarioId_idx
ON public.encaminhamentos_cepsi("estagiarioId");

CREATE INDEX encaminhamentos_cepsi_supervisorId_idx
ON public.encaminhamentos_cepsi("supervisorId");

COMMIT;
