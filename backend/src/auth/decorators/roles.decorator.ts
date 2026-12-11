import { SetMetadata } from '@nestjs/common';
import type { AccessRole, UserFunction } from '@prisma/client';

export const ROLES_KEY = 'required_access_roles';
export const FUNCTIONS_KEY = 'required_user_functions';

// Restringe ações administrativas da plataforma.
export const Roles = (...roles: AccessRole[]) =>
  SetMetadata(ROLES_KEY, roles);

// Restringe ações operacionais conforme as funções exercidas no CEPSI.
export const Functions = (...functions: UserFunction[]) =>
  SetMetadata(FUNCTIONS_KEY, functions);
