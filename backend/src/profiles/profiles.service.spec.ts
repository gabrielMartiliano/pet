import { ConflictException } from '@nestjs/common';
import { AdminAuditService } from '../admin-audit/admin-audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProfilesService } from './profiles.service';

describe('ProfilesService', () => {
  const txMock = {
    perfil: {
      create: jest.fn(),
      update: jest.fn(),
    },
    perfilPermissao: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const prismaMock = {
    $transaction: jest.fn((fn: (tx: typeof txMock) => unknown) => fn(txMock)),
    perfil: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const auditMock = {
    record: jest.fn(),
  };

  let service: ProfilesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProfilesService(
      prismaMock as unknown as PrismaService,
      auditMock as unknown as AdminAuditService,
    );
  });

  it('remove permissões duplicadas ao criar perfil e registra auditoria', async () => {
    prismaMock.perfil.findFirst.mockResolvedValue(null);
    txMock.perfil.create.mockResolvedValue({
      id: 'perfil-uuid',
      nome: 'Recepção',
      ativo: true,
      permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
      _count: { usuarios: 0 },
    });

    await service.create(
      {
        nome: 'Recepção',
        permissoes: [
          { modulo: 'PACIENTES', acao: 'VISUALIZAR' },
          { modulo: 'PACIENTES', acao: 'VISUALIZAR' },
        ],
      },
      { id: 1, nome: 'Admin' },
    );

    expect(txMock.perfil.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          permissoes: {
            create: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
          },
        }) as unknown,
      }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      txMock,
      expect.objectContaining({ acao: 'CRIAR_PERFIL' }),
    );
  });

  it('rejeita nome de perfil duplicado', async () => {
    prismaMock.perfil.findFirst.mockResolvedValue({ id: 'existing' });

    await expect(
      service.create(
        { nome: 'Administrador', permissoes: [] },
        { id: 1, nome: 'Admin' },
      ),
    ).rejects.toThrow(ConflictException);
  });
});
