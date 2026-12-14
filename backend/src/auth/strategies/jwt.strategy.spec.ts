import { UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = 'chave-secreta-de-teste-com-mais-de-32-chars';
  });

  afterAll(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
    },
  };

  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new JwtStrategy(prismaMock as unknown as PrismaService);
  });

  it('rejeita usuário desativado', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 1,
      nome: 'Inativo',
      email: 'inativo@uft.edu.br',
      accessRole: 'USUARIO',
      funcoes: [],
      ativo: false,
      tokenVersion: 0,
      perfil: null,
    });

    await expect(
      strategy.validate({ sub: 1, tokenVersion: 0 }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejeita token com tokenVersion desatualizado', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 2,
      nome: 'Resetado',
      email: 'reset@uft.edu.br',
      accessRole: 'USUARIO',
      funcoes: [],
      ativo: true,
      tokenVersion: 3,
      perfil: null,
    });

    await expect(
      strategy.validate({ sub: 2, tokenVersion: 2 }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('retorna permissões vazias quando o perfil vinculado está inativo', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 3,
      nome: 'Ana',
      email: 'ana@uft.edu.br',
      accessRole: 'USUARIO',
      funcoes: ['SUPERVISOR'],
      ativo: true,
      tokenVersion: 1,
      perfil: {
        id: 'perfil-1',
        nome: 'Clínico',
        ativo: false,
        permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
      },
    });

    const user = await strategy.validate({ sub: 3, tokenVersion: 1 });
    expect(user.permissoes).toEqual([]);
    expect(user.funcoes).toEqual(['SUPERVISOR']);
  });

  it('retorna permissões, perfil e funções atuais quando usuário e perfil estão ativos', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 4,
      nome: 'Carlos',
      email: 'carlos@uft.edu.br',
      accessRole: 'ADMIN',
      funcoes: ['COORDENADOR', 'SUPERVISOR'],
      ativo: true,
      tokenVersion: 0,
      perfil: {
        id: 'perfil-admin',
        nome: 'Administrador',
        ativo: true,
        permissoes: [{ modulo: 'USUARIOS', acao: 'CRIAR' }],
      },
    });

    const user = await strategy.validate({ sub: 4, tokenVersion: 0 });
    expect(user).toEqual(
      expect.objectContaining({
        id: 4,
        accessRole: 'ADMIN',
        funcoes: ['COORDENADOR', 'SUPERVISOR'],
        permissoes: [{ modulo: 'USUARIOS', acao: 'CRIAR' }],
      }),
    );
  });
});
