"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import type { AcaoPermissao, ModuloSistema } from "@/lib/auth";

export function PermissionGuard({
  modulo,
  acao = "VISUALIZAR",
  children,
}: {
  modulo: ModuloSistema;
  acao?: AcaoPermissao;
  children: React.ReactNode;
}) {
  const { user, loading, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="card flex items-center justify-center py-12 text-sm text-slate-500">
        Verificando permissões de acesso...
      </div>
    );
  }

  if (!user || !hasPermission(modulo, acao)) {
    return (
      <div className="card mx-auto max-w-xl text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <ShieldAlert size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Acesso não autorizado a este módulo
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          O perfil atribuído à sua conta não possui permissão para acessar esta
          funcionalidade. Solicite liberação a um administrador, se necessário.
        </p>
        <div className="mt-5">
          <Link href="/" className="btn-secondary text-sm">
            Voltar ao painel
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
