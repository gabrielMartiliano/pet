import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth & RBAC (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  const usersById = new Map<number, Record<string, unknown>>([
    [
      1,
      {
        id: 1,
        nome: 'Admin Sem Funcao Clinica',
        email: 'admin@uft.edu.br',
        accessRole: 'ADMIN',
        funcoes: [],
        ativo: true,
        tokenVersion: 0,
        perfil: {
          id: 'perfil-admin',
          nome: 'Administrador',
          ativo: true,
          permissoes: [
            { modulo: 'USUARIOS', acao: 'VISUALIZAR' },
            { modulo: 'PACIENTES', acao: 'VISUALIZAR' },
            { modulo: 'TRIAGENS', acao: 'CRIAR' },
          ],
        },
      },
    ],
    [
      2,
      {
        id: 2,
        nome: 'Recepcao Padrao',
        email: 'recepcao@uft.edu.br',
        accessRole: 'USUARIO',
        funcoes: ['RECEPCAO'],
        ativo: true,
        tokenVersion: 0,
        perfil: {
          id: 'perfil-recepcao',
          nome: 'Recepção',
          ativo: true,
          permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
        },
      },
    ],
    [
      3,
      {
        id: 3,
        nome: 'Usuario Inativo',
        email: 'inativo@uft.edu.br',
        accessRole: 'USUARIO',
        funcoes: [],
        ativo: false,
        tokenVersion: 0,
        perfil: null,
      },
    ],
  ]);

  const prismaMock = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(
      (ops: Promise<unknown>[] | ((tx: unknown) => unknown)) => {
        if (Array.isArray(ops)) return Promise.all(ops);
        if (typeof ops === 'function') return ops(prismaMock);
        return Promise.resolve(ops);
      },
    ),
    user: {
      findUnique: jest.fn(({ where }: { where: { id?: number } }) =>
        Promise.resolve(where.id ? (usersById.get(where.id) ?? null) : null),
      ),
      findMany: jest.fn(() => Promise.resolve([])),
      count: jest.fn(() => Promise.resolve(0)),
    },
    patient: {
      findMany: jest.fn(() => Promise.resolve([])),
      count: jest.fn(() => Promise.resolve(0)),
    },
    filaEspera: {
      findMany: jest.fn(() => Promise.resolve([])),
      count: jest.fn(() => Promise.resolve(0)),
    },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET =
      process.env.JWT_SECRET ||
      'chave-secreta-e2e-com-mais-de-32-caracteres-2026';
    process.env.DATABASE_URL =
      process.env.DATABASE_URL ||
      'postgresql://user:pass@localhost:5432/pet?schema=public';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    jwtService = moduleFixture.get(JwtService);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  async function cookieFor(userId: number) {
    const user = usersById.get(userId)!;
    const token = await jwtService.signAsync({
      sub: userId,
      email: user.email,
      tokenVersion: user.tokenVersion,
    });
    return `token=${token}`;
  }

  it('GET /api/auth responde 200', () => {
    return request(app.getHttpServer())
      .get('/api/auth')
      .expect(200)
      .expect({ message: 'API de autenticação funcionando!' });
  });

  it('bloqueia rotas protegidas sem cookie de sessão (401)', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/users').expect(401);
    await request(app.getHttpServer()).get('/api/profiles').expect(401);
    await request(app.getHttpServer()).get('/api/pacientes').expect(401);
    await request(app.getHttpServer()).get('/api/fila-espera').expect(401);
  });

  it('bloqueia usuário desativado mesmo com JWT válido (401)', async () => {
    const cookie = await cookieFor(3);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('impede usuário comum de acessar painel administrativo (403)', async () => {
    const cookie = await cookieFor(2);
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Cookie', cookie)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/profiles')
      .set('Cookie', cookie)
      .expect(403);
  });

  it('permite usuário comum apenas nos módulos permitidos pelo perfil', async () => {
    const cookie = await cookieFor(2);
    await request(app.getHttpServer())
      .get('/api/pacientes')
      .set('Cookie', cookie)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/fila-espera')
      .set('Cookie', cookie)
      .expect(403);
  });

  it('permite ADMIN em /api/users, mas bloqueia ADMIN sem função clínica em triagem (403)', async () => {
    const cookie = await cookieFor(1);
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Cookie', cookie)
      .expect(200);
    await request(app.getHttpServer())
      .patch('/api/fila-espera/00000000-0000-4000-8000-000000000001/triagem')
      .set('Cookie', cookie)
      .send({
        dataTriagem: '2026-12-14',
        responsavelId: 1,
        resultado: 'PERMANECE_CEPSI',
        encaminhamentos: [{ modalidade: 'AVALIACAO_PSICOLOGICA' }],
      })
      .expect(403);
  });
});
