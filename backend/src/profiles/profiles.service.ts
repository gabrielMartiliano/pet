import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcaoPermissao, ModuloSistema } from '@prisma/client';
import { AdminAuditService } from '../admin-audit/admin-audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProfileDto, PermissionItemDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

type AuditActor = { id: number; nome: string };

const PERMISSION_CATALOG: Array<{
  modulo: ModuloSistema;
  label: string;
  descricao: string;
  acoes: AcaoPermissao[];
}> = [
  {
    modulo: ModuloSistema.PACIENTES,
    label: 'Pacientes',
    descricao: 'Cadastro, consulta, edição e arquivamento de pacientes.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.FILA_ESPERA,
    label: 'Fila de Espera',
    descricao:
      'Entrada na fila, tentativas de contato, acompanhamento e situação.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.TRIAGENS,
    label: 'Gestão de Triagens',
    descricao:
      'Registro de triagem, modalidades do CEPSI, equipe e retificações.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.ATENDIMENTO,
    label: 'Atendimento',
    descricao: 'Prontuários, evoluções e acompanhamentos clínicos.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.RESERVAS,
    label: 'Reserva de Sala',
    descricao: 'Agendamento e gerenciamento de reservas de salas.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.CONTATO,
    label: 'Contato',
    descricao: 'Comunicação e registro de contatos externos.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.USUARIOS,
    label: 'Usuários',
    descricao: 'Administração de contas de acesso e credenciais.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.PERFIS,
    label: 'Perfis e Permissões',
    descricao: 'Configuração de perfis de acesso e matriz de permissões.',
    acoes: ['VISUALIZAR', 'CRIAR', 'EDITAR', 'EXCLUIR'],
  },
  {
    modulo: ModuloSistema.AUDITORIA,
    label: 'Auditoria',
    descricao: 'Consulta ao histórico de operações administrativas.',
    acoes: ['VISUALIZAR'],
  },
];

function deduplicatePermissions(
  items: PermissionItemDto[],
): PermissionItemDto[] {
  const seen = new Set<string>();
  const result: PermissionItemDto[] = [];
  for (const item of items) {
    const key = `${item.modulo}:${item.acao}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push({ modulo: item.modulo, acao: item.acao });
    }
  }
  return result;
}

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AdminAuditService,
  ) {}

  getCatalog() {
    return {
      modulos: PERMISSION_CATALOG,
      acoes: [
        { acao: AcaoPermissao.VISUALIZAR, label: 'Visualizar' },
        { acao: AcaoPermissao.CRIAR, label: 'Criar' },
        { acao: AcaoPermissao.EDITAR, label: 'Editar' },
        { acao: AcaoPermissao.EXCLUIR, label: 'Excluir' },
      ],
    };
  }

  async findAll(includeInactive = true) {
    const profiles = await this.prisma.perfil.findMany({
      where: includeInactive ? undefined : { ativo: true },
      include: {
        permissoes: {
          select: { modulo: true, acao: true },
          orderBy: [{ modulo: 'asc' }, { acao: 'asc' }],
        },
        _count: {
          select: { usuarios: true },
        },
      },
      orderBy: { nome: 'asc' },
    });

    return { data: profiles };
  }

  async findOne(id: string) {
    const perfil = await this.prisma.perfil.findUnique({
      where: { id },
      include: {
        permissoes: {
          select: { modulo: true, acao: true },
          orderBy: [{ modulo: 'asc' }, { acao: 'asc' }],
        },
        usuarios: {
          select: {
            id: true,
            nome: true,
            email: true,
            accessRole: true,
            ativo: true,
          },
          orderBy: { nome: 'asc' },
        },
        _count: {
          select: { usuarios: true },
        },
      },
    });

    if (!perfil) {
      throw new NotFoundException('Perfil de acesso não encontrado.');
    }

    return perfil;
  }

  async create(dto: CreateProfileDto, actor: AuditActor) {
    const nome = dto.nome.trim();
    const existing = await this.prisma.perfil.findFirst({
      where: { nome: { equals: nome, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Já existe um perfil com este nome.');
    }

    const permissoes = deduplicatePermissions(dto.permissoes ?? []);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.perfil.create({
        data: {
          nome,
          descricao: dto.descricao?.trim() || null,
          ativo: dto.ativo ?? true,
          permissoes: {
            create: permissoes,
          },
        },
        include: {
          permissoes: {
            select: { modulo: true, acao: true },
            orderBy: [{ modulo: 'asc' }, { acao: 'asc' }],
          },
          _count: { select: { usuarios: true } },
        },
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'PERFIL',
        alvoId: created.id,
        acao: 'CRIAR_PERFIL',
        detalhes: {
          nome: created.nome,
          ativo: created.ativo,
          totalPermissoes: permissoes.length,
        },
      });

      return created;
    });
  }

  async update(id: string, dto: UpdateProfileDto, actor: AuditActor) {
    const current = await this.prisma.perfil.findUnique({
      where: { id },
      include: {
        permissoes: { select: { modulo: true, acao: true } },
      },
    });
    if (!current) {
      throw new NotFoundException('Perfil de acesso não encontrado.');
    }

    const nome = dto.nome !== undefined ? dto.nome.trim() : current.nome;
    if (nome.toLowerCase() !== current.nome.toLowerCase()) {
      const duplicate = await this.prisma.perfil.findFirst({
        where: {
          id: { not: id },
          nome: { equals: nome, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('Já existe outro perfil com este nome.');
      }
    }

    const nextPermissoes =
      dto.permissoes !== undefined
        ? deduplicatePermissions(dto.permissoes)
        : null;

    return this.prisma.$transaction(async (tx) => {
      if (nextPermissoes !== null) {
        await tx.perfilPermissao.deleteMany({
          where: { perfilId: id },
        });
        if (nextPermissoes.length > 0) {
          await tx.perfilPermissao.createMany({
            data: nextPermissoes.map((perm) => ({
              perfilId: id,
              modulo: perm.modulo,
              acao: perm.acao,
            })),
          });
        }
      }

      const updated = await tx.perfil.update({
        where: { id },
        data: {
          ...(dto.nome !== undefined ? { nome } : {}),
          ...(dto.descricao !== undefined
            ? { descricao: dto.descricao?.trim() || null }
            : {}),
          ...(dto.ativo !== undefined ? { ativo: dto.ativo } : {}),
        },
        include: {
          permissoes: {
            select: { modulo: true, acao: true },
            orderBy: [{ modulo: 'asc' }, { acao: 'asc' }],
          },
          _count: { select: { usuarios: true } },
        },
      });

      await this.auditService.record(tx, {
        autorId: actor.id,
        autorNome: actor.nome,
        alvoTipo: 'PERFIL',
        alvoId: id,
        acao:
          nextPermissoes !== null ? 'ATUALIZAR_PERMISSOES' : 'EDITAR_PERFIL',
        detalhes: {
          nomeAnterior: current.nome,
          nomeNovo: updated.nome,
          ativoAnterior: current.ativo,
          ativoNovo: updated.ativo,
          totalPermissoesAntes: current.permissoes.length,
          totalPermissoesDepois: updated.permissoes.length,
        },
      });

      return updated;
    });
  }
}
