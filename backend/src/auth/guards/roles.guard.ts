import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AccessRole, UserFunction } from '@prisma/client';
import { FUNCTIONS_KEY, ROLES_KEY } from '../decorators/roles.decorator';

type AuthenticatedUser = {
  accessRole?: AccessRole;
  funcoes?: UserFunction[];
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

    if ((!requiredRoles || requiredRoles.length === 0) &&
        (!requiredFunctions || requiredFunctions.length === 0)) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;

    if (!user) {
      throw new ForbiddenException('Usuário não autenticado.');
    }

    // Quando os dois metadados estão presentes, ambos precisam ser atendidos.
    if (requiredRoles?.length && !requiredRoles.includes(user.accessRole as AccessRole)) {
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

    return true;
  }
}
