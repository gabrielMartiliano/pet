import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccessRole, Prisma, UserFunction } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AdminAuditService } from '../admin-audit/admin-audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';

type AuditActor = { id: number; nome: string };

const SAFE_USER_SELECT = {
  id: true,
  nome: true,
  email: true,
  accessRole: true,
  funcoes: true,
  perfilId: true,
  ativo: true,
  loginAttempts: true,
  lockedUntil: true,
  createdAt: true,
  updatedAt: true,
  perfil: {
    select: {
      id: true,
      nome: true,
      ativo: true,
      permissoes: {
        select: {
          modulo: true,
          acao: true,
        },
        orderBy: [{ modulo: 'asc' as const }, { acao: 'asc' as const }],
      },
    },
  },
} satisfies Prisma.UserSelect;

function deduplicateFunctions(funcoes?: UserFunction[]): UserFunction[] {
  return [...new Set(funcoes ?? [])];
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {}

  async findAll(query: QueryUsersDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      ...(query.accessRole ? { accessRole: query.accessRole } : {}),
      ...(query.funcao ? { funcoes: { has: query.funcao } } : {}),
      ...(query.perfilId ? { perfilId: query.perfilId } : {}),
      ...(query.ativo !== undefined ? { ativo: query.ativo === 'true' } : {}),
      ...(search
        ? {
            OR: [
              { nome: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, totalUsers, activeUsers, adminUsers] =
      await this.prisma.$transaction([
        this.prisma.user.findMany({
          where,
          select: SAFE_USER_SELECT,
          orderBy: [{ ativo: 'desc' }, { nome: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.user.count({ where }),
        this.prisma.user.count(),
        this.prisma.user.count({ where: { ativo: true } }),
        this.prisma.user.count({
          where: { accessRole: 'ADMIN', ativo: true },
        }),
      ]);

    return {
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        total: totalUsers,
        ativos: activeUsers,
        inativos: totalUsers - activeUsers,
        adminsAtivos: adminUsers,
      },
    };
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: SAFE_USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    return user;
  }

  private async validateProfileId(
    tx: Prisma.TransactionClient,
    perfilId: string | null | undefined,
  ): Promise<string | null | undefined> {
    if (perfilId === undefined) return undefined;
    if (perfilId === null || perfilId === '') return null;

    const perfil = await tx.perfil.findUnique({
      where: { id: perfilId },
      select: { id: true, ativo: true },
    });

    if (!perfil || !perfil.ativo) {
      throw new BadRequestException(
        'O perfil de acesso selecionado não existe ou está inativo.',
      );
    }

    return perfil.id;
  }

  private async assertAdminSafety(
    tx: Prisma.TransactionClient,
    target: { id: number; accessRole: AccessRole; ativo: boolean },
    nextAccessRole: AccessRole,
    nextAtivo: boolean,
    actorId: number,
  ) {
    if (target.id === actorId && !nextAtivo) {
      throw new BadRequestException(
        'Você não pode desativar a sua própria conta.',
      );
    }

    if (target.id === actorId && nextAccessRole !== AccessRole.ADMIN) {
      throw new BadRequestException(
        'Você não pode remover o seu próprio perfil de administrador.',
      );
    }

    const wasActiveAdmin =
      target.accessRole === AccessRole.ADMIN && target.ativo;
    const staysActiveAdmin = nextAccessRole === AccessRole.ADMIN && nextAtivo;

    if (wasActiveAdmin && !staysActiveAdmin) {
      const remainingAdmins = await tx.user.count({
        where: {
          accessRole: AccessRole.ADMIN,
          ativo: true,
          id: { not: target.id },
        },
      });
      if (remainingAdmins === 0) {
        throw new BadRequestException(
          'O sistema precisa manter pelo menos um administrador ativo.',
        );
      }
    }
  }

  async create(dto: CreateUserDto, actor: AuditActor) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const funcoes = deduplicateFunctions(dto.funcoes);
    const passwordHash = await bcrypt.hash(dto.password, 12);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException(
          'Já existe um usuário cadastrado com este e-mail.',
        );
      }

      const validPerfilId = await this.validateProfileId(tx, dto.perfilId);

      // ADMIN não ganha funções clínicas automaticamente; usa apenas o que foi enviado.
      const created = await tx.user.create({
        data: {
          nome: dto.nome.trim(),
          email: normalizedEmail,
          password: passwordHash,
          accessRole: dto.accessRole,
          funcoes,
          perfilId: validPerfilId ?? null,
          ativo: dto.ativo ?? true,
        },
        select: SAFE_USER_SELECT,
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'USUARIO',
        alvoId: String(created.id),
        acao: 'CRIAR_USUARIO',
        detalhes: {
          nome: created.nome,
          email: created.email,
          accessRole: created.accessRole,
          funcoes: created.funcoes,
          perfilId: created.perfilId,
          ativo: created.ativo,
        },
      });

      return created;
    });
  }

  async update(id: number, dto: UpdateUserDto, actor: AuditActor) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          nome: true,
          email: true,
          accessRole: true,
          funcoes: true,
          perfilId: true,
          ativo: true,
        },
      });

      if (!current) {
        throw new NotFoundException('Usuário não encontrado.');
      }

      const nextAccessRole = dto.accessRole ?? current.accessRole;
      const nextAtivo = dto.ativo ?? current.ativo;

      await this.assertAdminSafety(
        tx,
        current,
        nextAccessRole,
        nextAtivo,
        actor.id,
      );

      let normalizedEmail: string | undefined;
      if (dto.email !== undefined) {
        normalizedEmail = dto.email.trim().toLowerCase();
        if (normalizedEmail !== current.email) {
          const duplicate = await tx.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true },
          });
          if (duplicate) {
            throw new ConflictException(
              'Já existe outro usuário utilizando este e-mail.',
            );
          }
        }
      }

      const validPerfilId =
        dto.perfilId !== undefined && dto.perfilId === current.perfilId
          ? current.perfilId
          : await this.validateProfileId(tx, dto.perfilId);
      const nextFuncoes =
        dto.funcoes !== undefined
          ? deduplicateFunctions(dto.funcoes)
          : undefined;
      const deactivating = current.ativo && !nextAtivo;
      const reactivating = !current.ativo && nextAtivo;

      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(dto.nome !== undefined ? { nome: dto.nome.trim() } : {}),
          ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
          ...(dto.accessRole !== undefined
            ? { accessRole: dto.accessRole }
            : {}),
          ...(nextFuncoes !== undefined ? { funcoes: nextFuncoes } : {}),
          ...(validPerfilId !== undefined ? { perfilId: validPerfilId } : {}),
          ...(dto.ativo !== undefined ? { ativo: dto.ativo } : {}),
          ...(deactivating ? { tokenVersion: { increment: 1 } } : {}),
          ...(reactivating ? { loginAttempts: 0, lockedUntil: null } : {}),
        },
        select: SAFE_USER_SELECT,
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'USUARIO',
        alvoId: String(id),
        acao: 'EDITAR_USUARIO',
        detalhes: {
          antes: {
            nome: current.nome,
            email: current.email,
            accessRole: current.accessRole,
            funcoes: current.funcoes,
            perfilId: current.perfilId,
            ativo: current.ativo,
          },
          depois: {
            nome: updated.nome,
            email: updated.email,
            accessRole: updated.accessRole,
            funcoes: updated.funcoes,
            perfilId: updated.perfilId,
            ativo: updated.ativo,
          },
        },
      });

      return updated;
    });
  }

  async updateStatus(id: number, ativo: boolean, actor: AuditActor) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          nome: true,
          email: true,
          accessRole: true,
          ativo: true,
        },
      });

      if (!current) {
        throw new NotFoundException('Usuário não encontrado.');
      }

      await this.assertAdminSafety(
        tx,
        current,
        current.accessRole,
        ativo,
        actor.id,
      );

      const updated = await tx.user.update({
        where: { id },
        data: {
          ativo,
          ...(ativo
            ? { loginAttempts: 0, lockedUntil: null }
            : { tokenVersion: { increment: 1 } }),
        },
        select: SAFE_USER_SELECT,
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'USUARIO',
        alvoId: String(id),
        acao: ativo ? 'ATIVAR_USUARIO' : 'DESATIVAR_USUARIO',
        detalhes: {
          nome: updated.nome,
          email: updated.email,
          ativoAnterior: current.ativo,
          ativoNovo: updated.ativo,
        },
      });

      return updated;
    });
  }

  async resetPassword(id: number, password: string, actor: AuditActor) {
    const passwordHash = await bcrypt.hash(password, 12);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.user.findUnique({
        where: { id },
        select: { id: true, nome: true, email: true },
      });

      if (!current) {
        throw new NotFoundException('Usuário não encontrado.');
      }

      await tx.user.update({
        where: { id },
        data: {
          password: passwordHash,
          loginAttempts: 0,
          lockedUntil: null,
          tokenVersion: { increment: 1 },
        },
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'USUARIO',
        alvoId: String(id),
        acao: 'REDEFINIR_SENHA',
        detalhes: {
          nome: current.nome,
          email: current.email,
        },
      });

      return { message: 'Credenciais redefinidas com sucesso.' };
    });
  }
}
