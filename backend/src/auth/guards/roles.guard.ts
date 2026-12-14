import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AccessRole, UserFunction } from '@prisma/client';
import {
  ANY_PERMISSIONS_KEY,
  FUNCTIONS_KEY,
  PERMISSIONS_KEY,
  PermissionRequirement,
  ROLES_KEY,
} from '../decorators/roles.decorator';

type AuthenticatedUser = {
  accessRole?: AccessRole;
  funcoes?: UserFunction[];
  permissoes?: PermissionRequirement[];
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<AccessRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredFunctions = this.reflector.getAllAndOverride<UserFunction[]>(
      FUNCTIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredPermissions = this.reflector.getAllAndOverride<
      PermissionRequirement[]
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    const anyPermissions = this.reflector.getAllAndOverride<
      PermissionRequirement[]
    >(ANY_PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (
      (!requiredRoles || requiredRoles.length === 0) &&
      (!requiredFunctions || requiredFunctions.length === 0) &&
      (!requiredPermissions || requiredPermissions.length === 0) &&
      (!anyPermissions || anyPermissions.length === 0)
    ) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Usuário não autenticado.');
    }

    // Quando múltiplos metadados estão presentes, todos precisam ser atendidos.
    if (
      requiredRoles?.length &&
      !requiredRoles.includes(user.accessRole as AccessRole)
    ) {
      throw new ForbiddenException(
        'Seu perfil de acesso não permite executar esta operação.',
      );
    }

    if (
      requiredFunctions?.length &&
      !requiredFunctions.some((funcao) => user.funcoes?.includes(funcao))
    ) {
      throw new ForbiddenException(
        'Você não possui a função necessária no CEPSI para executar esta operação.',
      );
    }

    const userPermissions = user.permissoes ?? [];

    if (requiredPermissions?.length) {
      const hasAllPermissions = requiredPermissions.every((required) =>
        userPermissions.some(
          (perm) =>
            perm.modulo === required.modulo && perm.acao === required.acao,
        ),
      );

      if (!hasAllPermissions) {
        throw new ForbiddenException(
          'Você não possui permissão para executar esta operação.',
        );
      }
    }

    if (anyPermissions?.length) {
      const hasAnyPermission = anyPermissions.some((required) =>
        userPermissions.some(
          (perm) =>
            perm.modulo === required.modulo && perm.acao === required.acao,
        ),
      );

      if (!hasAnyPermission) {
        throw new ForbiddenException(
          'Você não possui permissão para executar esta operação.',
        );
      }
    }

    return true;
  }
}
