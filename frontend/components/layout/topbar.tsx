"use client";

import { useState } from "react";
import { LogOut, Menu, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { ACCESS_ROLE_LABEL, USER_FUNCTION_LABEL } from "@/lib/auth";

interface TopbarProps {
  onMenuClick: () => void;
}

export function Topbar({ onMenuClick }: TopbarProps) {
  const { user, loading, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await logout();
  };

  const subtitle = user
    ? [
        ACCESS_ROLE_LABEL[user.accessRole],
        user.perfil?.nome,
        ...(user.funcoes?.map((f) => USER_FUNCTION_LABEL[f]) ?? []),
      ]
        .filter(Boolean)
        .join(" · ")
    : loading
      ? "Carregando sessão..."
      : "Sessão indisponível";

  return (
    <header className="app-topbar">
      <div className="topbar-left">
        <button
          className="topbar-menu-button"
          onClick={onMenuClick}
          aria-label="Abrir menu"
        >
          <Menu size={23} />
        </button>

        <div className="topbar-title">
          <strong>Portal do Colaborador</strong>
          <span>Sistema de Gestão</span>
        </div>
      </div>

      <div className="topbar-right">
        <div className="topbar-profile">
          <div className="profile-avatar">
            {user?.accessRole === "ADMIN" ? (
              <ShieldCheck size={19} />
            ) : (
              <UserRound size={19} />
            )}
          </div>

          <div className="profile-info">
            <strong>{user?.nome ?? "Colaborador"}</strong>
            <span>{subtitle}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
          title="Sair do sistema"
        >
          <LogOut size={14} />
          <span className="hidden sm:inline">
            {loggingOut ? "Saindo..." : "Sair"}
          </span>
        </button>
      </div>
    </header>
  );
}
