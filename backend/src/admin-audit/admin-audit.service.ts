import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type PrismaLike = PrismaService | Prisma.TransactionClient | PrismaClient;

export type AuditEntryInput = {
  autorId: number;
  autorNome: string;
  alvoTipo: 'USUARIO' | 'PERFIL';
  alvoId: string;
  acao: string;
  detalhes?: Prisma.InputJsonValue;
};

@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(client: PrismaLike, input: AuditEntryInput) {
    return client.auditoriaAdmin.create({
      data: {
        autorId: input.autorId,
        autorNome: input.autorNome,
        alvoTipo: input.alvoTipo,
        alvoId: input.alvoId,
        acao: input.acao,
        detalhes: input.detalhes,
      },
    });
  }

  async findAll(query: {
    page?: string;
    limit?: string;
    acao?: string;
    alvoTipo?: string;
    search?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: Prisma.AuditoriaAdminWhereInput = {
      ...(query.acao ? { acao: query.acao } : {}),
      ...(query.alvoTipo ? { alvoTipo: query.alvoTipo } : {}),
      ...(search
        ? {
            OR: [
              { autorNome: { contains: search, mode: 'insensitive' } },
              { acao: { contains: search, mode: 'insensitive' } },
              { alvoId: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditoriaAdmin.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditoriaAdmin.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
