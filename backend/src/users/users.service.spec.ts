import { BadRequestException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AdminAuditService } from '../admin-audit/admin-audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

jest.mock('bcrypt');

describe('UsersService', () => {
  const txMock = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    perfil: {
      findUnique: jest.fn(),
    },
  };

  const prismaMock = {
    $transaction: jest.fn((fn: (tx: typeof txMock) => unknown) => fn(txMock)),
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
  };

  const auditMock = {
    record: jest.fn(),
  };

  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(
      prismaMock as unknown as PrismaService,
      auditMock as unknown as AdminAuditService,
    );
  });

  it('cria usuário com múltiplas funções sem atribuir funções extras para ADMIN', async () => {
    jest.mocked(bcrypt.hash).mockResolvedValue('hashed-pass');
    txMock.user.findUnique.mockResolvedValue(null);
    txMock.perfil.findUnique.mockResolvedValue({
      id: 'perfil-admin',
      ativo: true,
    });
    txMock.user.create.mockResolvedValue({
      id: 2,
      nome: 'Gestor',
      email: 'gestor@uft.edu.br',
      accessRole: 'ADMIN',
      funcoes: [],
      perfilId: 'perfil-admin',
      ativo: true,
    });

    const created = await service.create(
      {
        nome: 'Gestor',
        email: 'GESTOR@uft.edu.br',
        password: 'Password@1',
        accessRole: 'ADMIN',
        funcoes: [],
        perfilId: 'perfil-admin',
      },
      { id: 1, nome: 'Root' },
    );

    expect(txMock.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'gestor@uft.edu.br',
          accessRole: 'ADMIN',
          funcoes: [],
        }) as unknown,
      }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      txMock,
      expect.objectContaining({ acao: 'CRIAR_USUARIO' }),
    );
    expect(created.id).toBe(2);
  });

  it('impede cadastro com e-mail duplicado', async () => {
    jest.mocked(bcrypt.hash).mockResolvedValue('hashed-pass');
    txMock.user.findUnique.mockResolvedValue({ id: 9 });

    await expect(
      service.create(
        {
          nome: 'Dup',
          email: 'dup@uft.edu.br',
          password: 'Password@1',
          accessRole: 'USUARIO',
        },
        { id: 1, nome: 'Root' },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('impede administrador de desativar a própria conta', async () => {
    txMock.user.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Admin',
      email: 'admin@uft.edu.br',
      accessRole: 'ADMIN',
      ativo: true,
    });

    await expect(
      service.updateStatus(1, false, { id: 1, nome: 'Admin' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('impede desativação do último administrador ativo', async () => {
    txMock.user.findUnique.mockResolvedValue({
      id: 2,
      nome: 'Outro Admin',
      email: 'outro@uft.edu.br',
      accessRole: 'ADMIN',
      ativo: true,
    });
    txMock.user.count.mockResolvedValue(0);

    await expect(
      service.updateStatus(2, false, { id: 1, nome: 'Actor' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('redefine credenciais incrementando tokenVersion e registrando auditoria sem expor senha', async () => {
    jest.mocked(bcrypt.hash).mockResolvedValue('new-hash');
    txMock.user.findUnique.mockResolvedValue({
      id: 3,
      nome: 'Recepcao',
      email: 'recepcao@uft.edu.br',
    });
    txMock.user.update.mockResolvedValue({});

    await service.resetPassword(3, 'NovaSenha@1', { id: 1, nome: 'Admin' });

    expect(txMock.user.update).toHaveBeenCalledWith({
      where: { id: 3 },
      data: {
        password: 'new-hash',
        loginAttempts: 0,
        lockedUntil: null,
        tokenVersion: { increment: 1 },
      },
    });
    expect(auditMock.record).toHaveBeenCalledWith(
      txMock,
      expect.objectContaining({
        acao: 'REDEFINIR_SENHA',
        alvoId: '3',
      }),
    );
  });

  it('impede administrador de remover o próprio accessRole ADMIN', async () => {
    txMock.user.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Admin',
      email: 'admin@uft.edu.br',
      accessRole: 'ADMIN',
      funcoes: [],
      perfilId: 'perfil-admin',
      ativo: true,
    });

    await expect(
      service.update(1, { accessRole: 'USUARIO' }, { id: 1, nome: 'Admin' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('preserva múltiplas funções, zera bloqueio ao reativar e mantém perfil inativo já vinculado', async () => {
    txMock.user.findUnique.mockResolvedValue({
      id: 5,
      nome: 'Maria',
      email: 'maria@uft.edu.br',
      accessRole: 'USUARIO',
      funcoes: ['COORDENADOR'],
      perfilId: 'perfil-inativo',
      ativo: false,
    });
    txMock.user.update.mockResolvedValue({
      id: 5,
      nome: 'Maria Souza',
      email: 'maria@uft.edu.br',
      accessRole: 'USUARIO',
      funcoes: ['COORDENADOR', 'SUPERVISOR'],
      perfilId: 'perfil-inativo',
      ativo: true,
    });

    const updated = await service.update(
      5,
      {
        nome: 'Maria Souza',
        funcoes: ['COORDENADOR', 'SUPERVISOR'],
        perfilId: 'perfil-inativo',
        ativo: true,
      },
      { id: 1, nome: 'Admin' },
    );

    expect(txMock.perfil.findUnique).not.toHaveBeenCalled();
    expect(txMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          funcoes: ['COORDENADOR', 'SUPERVISOR'],
          perfilId: 'perfil-inativo',
          ativo: true,
          loginAttempts: 0,
          lockedUntil: null,
        }) as unknown,
      }),
    );
    expect(updated.funcoes).toEqual(['COORDENADOR', 'SUPERVISOR']);
  });
});
