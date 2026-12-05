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
      return await this.prisma.patient.create({
        data: this.toDatabaseData(dto),
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async findAll(query: QueryPacientesDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const search = query.search?.trim();

    const where: Prisma.PatientWhereInput = {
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
        orderBy: { createdAt: 'desc' },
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

    if (!paciente) {
      throw new NotFoundException('Paciente não encontrado.');
    }

    return paciente;
  }

  async update(id: string, dto: UpdatePacienteDto) {
    await this.findOne(id);

    try {
      return await this.prisma.patient.update({
        where: { id },
        data: this.toDatabaseData(dto),
      });
    } catch (error) {
      this.handlePrismaError(error);
    }
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.patient.delete({ where: { id } });

    return { message: 'Paciente excluído com sucesso.' };
  }

  async getStats() {
    const [total, aguardandoTriagem, emAtendimento] =
      await this.prisma.$transaction([
        this.prisma.patient.count(),
        this.prisma.patient.count({
          where: { status: 'AGUARDANDO_TRIAGEM' },
        }),
        this.prisma.patient.count({
          where: { status: 'EM_ATENDIMENTO' },
        }),
      ]);

    return { total, aguardandoTriagem, emAtendimento };
  }

  private toDatabaseData(
    dto: CreatePacienteDto | UpdatePacienteDto,
  ): Prisma.PatientUncheckedCreateInput {
    const data: Record<string, unknown> = { ...dto };

    if (dto.dataNascimento) {
      data.dataNascimento = new Date(dto.dataNascimento);
    }

    if (dto.dataAdmissao) {
      data.dataAdmissao = new Date(dto.dataAdmissao);
    }

    return data as Prisma.PatientUncheckedCreateInput;
  }

  private handlePrismaError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Já existe um paciente com esse CPF.');
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new NotFoundException('Paciente não encontrado.');
    }

    throw error;
  }
}
