import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePacienteDto } from './dto/create-paciente.dto';
import { QueryPacientesDto } from './dto/query-pacientes.dto';
import { UpdatePacienteDto } from './dto/update-paciente.dto';

@Injectable()
export class PacientesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePacienteDto) {
    try {
      // Cadastro não significa entrada automática na fila. O paciente começa
      // como CADASTRADO e é enviado à triagem por uma ação explícita.
      return await this.prisma.patient.create({
        data: {
          ...this.toDatabaseData(dto),
          status: 'CADASTRADO',
        },
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findAll(query: QueryPacientesDto) {
    return this.listPatients(query, false);
  }

  async findArchived(query: QueryPacientesDto) {
    return this.listPatients(query, true);
  }

  private async listPatients(query: QueryPacientesDto, archived: boolean) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const search = query.search?.trim();

    const where: Prisma.PatientWhereInput = {
      arquivadoEm: archived ? { not: null } : null,
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { nomeCompleto: { contains: search, mode: 'insensitive' } },
              { nomeSocial: { contains: search, mode: 'insensitive' } },
              { cpf: { contains: search } },
              { telefoneCelular: { contains: search } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.patient.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: archived ? { arquivadoEm: 'desc' } : { createdAt: 'desc' },
      }),
      this.prisma.patient.count({ where }),
    ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const paciente = await this.prisma.patient.findUnique({ where: { id } });
    if (!paciente) throw new NotFoundException('Paciente não encontrado.');
    return paciente;
  }

  async update(id: string, dto: UpdatePacienteDto) {
    const paciente = await this.findOne(id);
    if (paciente.arquivadoEm) {
      throw new ConflictException('Este cadastro está arquivado. Restaure o paciente antes de editá-lo.');
    }

    try {
      const data = this.toDatabaseData(dto) as Prisma.PatientUncheckedUpdateInput;
      // O status é controlado pelo fluxo da fila, triagem e agenda. Não pode
      // ser alterado pelo formulário genérico de cadastro.
      delete data.status;
      return await this.prisma.patient.update({
        where: { id },
        data,
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async archive(id: string, motivo?: string) {
    return this.prisma.$transaction(async (tx) => {
      const paciente = await tx.patient.findUnique({ where: { id } });
      if (!paciente) throw new NotFoundException('Paciente não encontrado.');
      if (paciente.arquivadoEm) {
        throw new ConflictException('Este paciente já está arquivado.');
      }

      const entradasAtivas = await tx.filaEspera.count({
        where: {
          pacienteId: id,
          situacao: {
            notIn: ['DESISTIU', 'FINALIZADO', 'CANCELADO', 'ENCAMINHADO_OUTRO_SERVICO'] as any,
          },
        },
      });

      if (entradasAtivas > 0) {
        throw new ConflictException(
          'Este paciente possui um processo ativo na fila de espera. Conclua, cancele ou encaminhe o processo antes de arquivar o cadastro.',
        );
      }

      return tx.patient.update({
        where: { id },
        data: {
          arquivadoEm: new Date(),
          motivoArquivamento: motivo?.trim() || 'Arquivado pela gestão do CEPSI.',
        },
      });
    });
  }

  async restore(id: string) {
    const paciente = await this.findOne(id);
    if (!paciente.arquivadoEm) {
      throw new ConflictException('Este paciente não está arquivado.');
    }

    return this.prisma.patient.update({
      where: { id },
      data: {
        arquivadoEm: null,
        motivoArquivamento: null,
      },
    });
  }

  async remove(_id: string) {
    throw new ConflictException(
      'A exclusão permanente de pacientes está desabilitada para preservar o histórico. Utilize a operação de arquivamento.',
    );
  }

  async getStats() {
    const [total, aguardandoTriagem, emAtendimento, arquivados] = await this.prisma.$transaction([
      this.prisma.patient.count({ where: { arquivadoEm: null } }),
      this.prisma.patient.count({ where: { arquivadoEm: null, status: 'AGUARDANDO_TRIAGEM' } }),
      this.prisma.patient.count({ where: { arquivadoEm: null, status: 'EM_ATENDIMENTO' } }),
      this.prisma.patient.count({ where: { arquivadoEm: { not: null } } }),
    ]);
    return { total, aguardandoTriagem, emAtendimento, arquivados };
  }

  private toDatabaseData(
    dto: CreatePacienteDto | UpdatePacienteDto,
  ): Prisma.PatientUncheckedCreateInput {
    const data: Record<string, unknown> = { ...dto };
    if (dto.dataNascimento) data.dataNascimento = new Date(dto.dataNascimento);
    if (dto.dataAdmissao) data.dataAdmissao = new Date(dto.dataAdmissao);
    return data as Prisma.PatientUncheckedCreateInput;
  }

  private handlePrismaError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('Já existe um paciente com esse CPF.');
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new NotFoundException('Paciente não encontrado.');
    }
    throw error;
  }
}
