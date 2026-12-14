export type AccessRole = "ADMIN" | "USUARIO";

export type UserFunction =
  | "COORDENADOR"
  | "SUPERVISOR"
  | "ESTAGIARIO"
  | "RECEPCAO";

export type ModuloSistema =
  | "USUARIOS"
  | "PERFIS"
  | "PACIENTES"
  | "FILA_ESPERA"
  | "TRIAGENS"
  | "ATENDIMENTO"
  | "RESERVAS"
  | "CONTATO"
  | "AUDITORIA";

export type AcaoPermissao = "VISUALIZAR" | "CRIAR" | "EDITAR" | "EXCLUIR";

export type PermissionItem = {
  modulo: ModuloSistema;
  acao: AcaoPermissao;
};

export type AuthUser = {
  id: number;
  nome: string;
  email: string;
  accessRole: AccessRole;
  funcoes: UserFunction[];
  ativo: boolean;
  perfil: {
    id: string;
    nome: string;
    ativo: boolean;
  } | null;
  permissoes: PermissionItem[];
};

export const ACCESS_ROLE_LABEL: Record<AccessRole, string> = {
  ADMIN: "Administrador",
  USUARIO: "Usuário",
};

export const USER_FUNCTION_OPTIONS: Array<{
  value: UserFunction;
  label: string;
  description: string;
}> = [
  {
    value: "COORDENADOR",
    label: "Coordenador",
    description: "Gerencia triagens, modalidades, equipe e retificações.",
  },
  {
    value: "SUPERVISOR",
    label: "Supervisor",
    description: "Realiza triagens e supervisiona encaminhamentos no CEPSI.",
  },
  {
    value: "ESTAGIARIO",
    label: "Estagiário",
    description: "Elegível para atuar em encaminhamentos clínicos.",
  },
  {
    value: "RECEPCAO",
    label: "Recepção",
    description: "Atua no acolhimento inicial, cadastro e fila.",
  },
];

export const USER_FUNCTION_LABEL: Record<UserFunction, string> = {
  COORDENADOR: "Coordenador",
  SUPERVISOR: "Supervisor",
  ESTAGIARIO: "Estagiário",
  RECEPCAO: "Recepção",
};

export const PASSWORD_POLICY_HINT =
  "Mínimo de 6 caracteres, incluindo letra maiúscula, minúscula, número e/ou caractere especial.";

export const PASSWORD_REGEX =
  /((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/;

export function validateStrongPassword(password: string): string | null {
  if (password.length < 6) {
    return "A senha deve conter pelo menos 6 caracteres.";
  }
  if (!PASSWORD_REGEX.test(password)) {
    return PASSWORD_POLICY_HINT;
  }
  return null;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = unknown>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backendUrl) {
    throw new Error("NEXT_PUBLIC_BACKEND_URL não foi configurada.");
  }

  const response = await fetch(`${backendUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    credentials: "include",
  });

  const raw = await response.text();
  let body: { message?: string | string[] } | null = null;
  if (raw) {
    try {
      body = JSON.parse(raw) as { message?: string | string[] };
    } catch {
      body = { message: raw };
    }
  }

  if (!response.ok) {
    const message = Array.isArray(body?.message)
      ? body.message.join(", ")
      : body?.message;
    throw new ApiError(message || `Erro ${response.status}`, response.status);
  }

  return body as T;
}
