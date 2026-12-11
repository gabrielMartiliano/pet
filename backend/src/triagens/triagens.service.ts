import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RegistrarTriagemDto } from './dto/registrar-triagem.dto';

const SITUACOES_TERMINAIS = ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'];
const RESULTADO_LABEL: Record<string, string> = {
  ENCAMINHAMENTO_EXTERNO: 'Encaminhamento para outro serviço',
  LISTA_ESPERA: 'Permanecer na lista de espera',
  PERMANENCIA_CEPSI: 'Permanência no CEPSI',
};
const MODALIDADE_LABEL: Record<string, string> = {
  AVALIACAO_PSICOLOGICA: 'Avaliação psicológica',
  PSICOTERAPIA_INDIVIDUAL_PSICANALISE: 'Psicoterapia individual / Psicanálise',
  PSICOTERAPIA_GRUPO: 'Psicoterapia em grupo',
};

@Injectable()
export class TriagensService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: { status?: string; search?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();
    const status = query.status?.toUpperCase();

    const where: any = {
      ...(status === 'PENDENTE' ? {
        passouTriagem: false,
        situacao: { notIn: SITUACOES_TERMINAIS as any },
      } : status === 'REALIZADA' ? { passouTriagem: true } : {}),
      ...(search ? { paciente: { OR: [
        { nomeCompleto: { contains: search, mode: 'insensitive' } },
        { nomeSocial: { contains: search, mode: 'insensitive' } },
        { cpf: { contains: search } },
        { telefone: { contains: search } },
        { telefoneCelular: { contains: search } },
      ] } } : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.filaEspera.findMany({
        where,
        include: {
          paciente: true,
          triagens: { orderBy: [{ dataTriagem: 'desc' }, { createdAt: 'desc' }], take: 1 },
        },
        orderBy: [{ dataEntrada: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.filaEspera.count({ where }),
    ]);

    return { data, pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async findOne(filaEsperaId: string) {
    const entry = await this.prisma.filaEspera.findUnique({
      where: { id: filaEsperaId },
      include: {
        paciente: true,
        triagens: { orderBy: [{ dataTriagem: 'desc' }, { createdAt: 'desc' }] },
      },
    });
    if (!entry) throw new NotFoundException('Registro da fila não encontrado.');
    return entry;
  }

  async stats() {
    const [pending, completed, externalReferral, waitingList, permanentCEPSI] = await this.prisma.$transaction([
      this.prisma.filaEspera.count({ where: { passouTriagem: false, situacao: { notIn: SITUACOES_TERMINAIS as any } } }),
      this.prisma.filaEspera.count({ where: { passouTriagem: true } }),
      this.prisma.triagem.count({ where: { resultado: 'ENCAMINHAMENTO_EXTERNO' } }),
      this.prisma.triagem.count({ where: { resultado: 'LISTA_ESPERA' } }),
      this.prisma.triagem.count({ where: { resultado: 'PERMANENCIA_CEPSI' } }),
    ]);
    return { pending, completed, externalReferral, waitingList, permanentCEPSI };
  }

  async registrar(filaEsperaId: string, dto: RegistrarTriagemDto, autorNome?: string) {
    const atual = await this.prisma.filaEspera.findUnique({ where: { id: filaEsperaId } });
    if (!atual) throw new NotFoundException('Registro da fila não encontrado.');
    if (SITUACOES_TERMINAIS.includes(atual.situacao)) {
      throw new BadRequestException('Não é possível triar um registro encerrado.');
    }
    if (atual.passouTriagem) {
      throw new BadRequestException('Este paciente já possui triagem registrada. Consulte o histórico para evitar duplicidade.');
    }
    if (dto.resultado === 'ENCAMINHAMENTO_EXTERNO' && !dto.destino?.trim()) {
      throw new BadRequestException('Informe o serviço para o qual a pessoa será encaminhada.');
    }
    if (dto.resultado === 'PERMANENCIA_CEPSI' && (!dto.modalidade || !dto.estagiario?.trim() || !dto.supervisor?.trim())) {
      throw new BadRequestException('Para permanência no CEPSI, informe modalidade, estagiário(a) e supervisor(a).');
    }

    const encaminhadoExterno = dto.resultado === 'ENCAMINHAMENTO_EXTERNO';
    const novaSituacao = encaminhadoExterno ? 'ENCAMINHADO_OUTRO_SERVICO' : 'AGUARDANDO_VAGA';
    const dataTriagem = new Date(dto.dataTriagem);
    const motivoSaida = encaminhadoExterno ? `Encaminhado para outro serviço: ${dto.destino!.trim()}` : null;
    const resultadoTexto = RESULTADO_LABEL[dto.resultado];
    const detalhes = [
      resultadoTexto,
      dto.destino?.trim() ? `Destino: ${dto.destino.trim()}` : null,
      dto.modalidade ? `Modalidade: ${MODALIDADE_LABEL[dto.modalidade] ?? dto.modalidade}` : null,
      dto.estagiario?.trim() ? `Estagiário(a): ${dto.estagiario.trim()}` : null,
      dto.supervisor?.trim() ? `Supervisor(a): ${dto.supervisor.trim()}` : null,
    ].filter(Boolean).join(' | ');

    return this.prisma.$transaction(async (tx) => {
      const triagem = await tx.triagem.create({
        data: {
          filaEsperaId,
          dataTriagem,
          responsavel: dto.responsavel.trim(),
          resultado: dto.resultado,
          destino: dto.destino?.trim() || null,
          modalidade: dto.modalidade || null,
          estagiario: dto.estagiario?.trim() || null,
          supervisor: dto.supervisor?.trim() || null,
          observacao: dto.observacao?.trim() || null,
        },
      });

      await tx.filaEspera.update({
        where: { id: filaEsperaId },
        data: {
          passouTriagem: true,
          triagemEm: dataTriagem,
          triagemResponsavel: dto.responsavel.trim(),
          triagemObservacao: dto.observacao?.trim() || null,
          situacao: novaSituacao as any,
          ...(encaminhadoExterno
            ? { dataSaida: dataTriagem, motivoSaida }
            : { dataSaida: null, motivoSaida: null }),
        },
      });

      await tx.historicoSituacao.create({
        data: {
          filaEsperaId,
          situacao: novaSituacao as any,
          campo: 'TRIAGEM',
          valorAnterior: 'Aguardando triagem',
          valorNovo: detalhes,
          motivo: dto.observacao?.trim() || null,
          autorNome: autorNome || 'Usuário não identificado',
        },
      });

      if (atual.situacao !== novaSituacao) {
        await tx.historicoSituacao.create({
          data: {
            filaEsperaId,
            situacao: novaSituacao as any,
            campo: 'SITUACAO',
            valorAnterior: atual.situacao,
            valorNovo: novaSituacao,
            motivo: motivoSaida || (encaminhadoExterno ? null : 'Triagem concluída.'),
            autorNome: autorNome || 'Usuário não identificado',
          },
        });
      }

      return triagem;
    });
  }
}
