import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ANY_PERMISSIONS_KEY,
  FUNCTIONS_KEY,
  PERMISSIONS_KEY,
  ROLES_KEY,
} from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

function makeContext(user: Record<string, unknown> | undefined) {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('permite ADMIN em rota com @Roles("ADMIN")', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === ROLES_KEY ? ['ADMIN'] : undefined,
      ),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(makeContext({ accessRole: 'ADMIN', funcoes: [] })),
    ).toBe(true);
  });

  it('impede ADMIN sem função COORDENADOR em rota com @Functions("COORDENADOR")', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === FUNCTIONS_KEY ? ['COORDENADOR'] : undefined,
      ),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(makeContext({ accessRole: 'ADMIN', funcoes: [] })),
    ).toThrow(ForbiddenException);
  });

  it('exige satisfação simultânea de @Roles, @Functions e @Permissions', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => {
        if (key === ROLES_KEY) return ['ADMIN'];
        if (key === FUNCTIONS_KEY) return ['COORDENADOR', 'SUPERVISOR'];
        if (key === PERMISSIONS_KEY) {
          return [{ modulo: 'TRIAGENS', acao: 'EDITAR' }];
        }
        return undefined;
      }),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(() =>
      guard.canActivate(
        makeContext({
          accessRole: 'ADMIN',
          funcoes: ['SUPERVISOR'],
          permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
        }),
      ),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(
        makeContext({
          accessRole: 'ADMIN',
          funcoes: ['SUPERVISOR'],
          permissoes: [{ modulo: 'TRIAGENS', acao: 'EDITAR' }],
        }),
      ),
    ).toBe(true);
  });

  it('permite acesso com @AnyPermissions quando ao menos uma permissão corresponde', () => {
    const reflector = {
      getAllAndOverride: jest.fn((key: string) =>
        key === ANY_PERMISSIONS_KEY
          ? [
              { modulo: 'FILA_ESPERA', acao: 'VISUALIZAR' },
              { modulo: 'TRIAGENS', acao: 'VISUALIZAR' },
            ]
          : undefined,
      ),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    expect(
      guard.canActivate(
        makeContext({
          accessRole: 'USUARIO',
          funcoes: [],
          permissoes: [{ modulo: 'TRIAGENS', acao: 'VISUALIZAR' }],
        }),
      ),
    ).toBe(true);

    expect(() =>
      guard.canActivate(
        makeContext({
          accessRole: 'USUARIO',
          funcoes: [],
          permissoes: [{ modulo: 'PACIENTES', acao: 'VISUALIZAR' }],
        }),
      ),
    ).toThrow(ForbiddenException);
  });
});
