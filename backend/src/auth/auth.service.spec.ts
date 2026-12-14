import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('fake-token'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('deve disparar erro se a conta estiver desativada', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'test@test.com',
      password: 'hashedpassword',
      ativo: false,
    });

    await expect(service.login('test@test.com', 'Password@1')).rejects.toThrow(
      'E-mail ou senha incorretos',
    );
  });

  it('deve disparar erro se a conta estiver bloqueada', async () => {
    const futureDate = new Date(Date.now() + 10000);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'test@test.com',
      password: 'hashedpassword',
      lockedUntil: futureDate,
      ativo: true,
    });

    await expect(service.login('test@test.com', 'password')).rejects.toThrow(
      'Muitas tentativas. Tente novamente mais tarde.',
    );
  });

  it('deve incrementar loginAttempts ao errar a senha', async () => {
    jest.mocked(bcrypt.compare).mockResolvedValue(false);

    mockPrisma.user.findUnique.mockResolvedValue({
      id: 1,
      email: 'test@test.com',
      password: 'hashedpassword',
      loginAttempts: 2,
      ativo: true,
    });

    mockPrisma.user.update.mockResolvedValue({});

    await expect(service.login('test@test.com', 'wrong')).rejects.toThrow(
      'E-mail ou senha incorretos',
    );

    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          loginAttempts: { increment: 1 },
        }) as unknown,
      }),
    );
  });

  it('deve autenticar usuário ativo retornando perfil, funções e permissões', async () => {
    jest.mocked(bcrypt.compare).mockResolvedValue(true);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 10,
      nome: 'Ana Silva',
      email: 'ana@uft.edu.br',
      password: 'hash',
      accessRole: 'USUARIO',
      funcoes: ['SUPERVISOR', 'COORDENADOR'],
      ativo: true,
      tokenVersion: 2,
      loginAttempts: 0,
      lockedUntil: null,
      perfil: {
        id: 'perfil-1',
        nome: 'Profissional de Saúde',
        ativo: true,
        permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
      },
    });
    mockPrisma.user.update.mockResolvedValue({});

    const res = await service.login('ANA@uft.edu.br', 'Senha@123');

    expect(mockJwt.signAsync).toHaveBeenCalledWith({
      sub: 10,
      email: 'ana@uft.edu.br',
      tokenVersion: 2,
    });
    expect(res.user).toEqual(
      expect.objectContaining({
        id: 10,
        accessRole: 'USUARIO',
        funcoes: ['SUPERVISOR', 'COORDENADOR'],
        permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
      }),
    );
  });
});
