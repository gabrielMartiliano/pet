"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

export function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, isAdmin } = useAuth();

  if (loading) {
    return (
      <div className="card flex items-center justify-center py-12 text-sm text-slate-500">
        Verificando permissões de administrador...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="card mx-auto max-w-xl text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <ShieldAlert size={24} />
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Acesso restrito a administradores
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          Seu usuário não possui privilégios administrativos para gerenciar
          usuários, perfis ou permissões.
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
