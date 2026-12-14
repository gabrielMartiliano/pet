import { SetMetadata } from '@nestjs/common';
import type {
  AccessRole,
  AcaoPermissao,
  ModuloSistema,
  UserFunction,
} from '@prisma/client';

export const ROLES_KEY = 'required_access_roles';
export const FUNCTIONS_KEY = 'required_user_functions';
export const PERMISSIONS_KEY = 'required_module_permissions';
export const ANY_PERMISSIONS_KEY = 'any_module_permissions';

export type PermissionRequirement = {
  modulo: ModuloSistema;
  acao: AcaoPermissao;
};

// Restringe ações administrativas da plataforma.
export const Roles = (...roles: AccessRole[]) => SetMetadata(ROLES_KEY, roles);

// Restringe ações operacionais conforme as funções exercidas no CEPSI.
export const Functions = (...functions: UserFunction[]) =>
  SetMetadata(FUNCTIONS_KEY, functions);

// Restringe acesso exigindo todas as permissões listadas.
export const Permissions = (...permissions: PermissionRequirement[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

// Restringe acesso exigindo pelo menos uma das permissões listadas.
export const AnyPermissions = (...permissions: PermissionRequirement[]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, permissions);
