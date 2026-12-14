"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UserPlus,
  ClipboardList,
  ClipboardCheck,
  CalendarDays,
  Stethoscope,
  Contact,
  Users,
  Shield,
  History,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import type { ModuloSistema } from "@/lib/auth";

interface SidebarProps {
  onNavigate?: () => void;
}

type MenuItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  modulo?: ModuloSistema;
};

const menuItems: MenuItem[] = [
  { label: "Painel", href: "/", icon: LayoutDashboard },
  {
    label: "Pacientes",
    href: "/pacientes",
    icon: UserPlus,
    modulo: "PACIENTES",
  },
  {
    label: "Fila de Espera",
    href: "/filaEspera",
    icon: ClipboardList,
    modulo: "FILA_ESPERA",
  },
  {
    label: "Gestão de Triagens",
    href: "/gestaoTriagens",
    icon: ClipboardCheck,
    modulo: "TRIAGENS",
  },
  {
    label: "Reserva de Sala",
    href: "/reservas",
    icon: CalendarDays,
    modulo: "RESERVAS",
  },
  {
    label: "Atendimento",
    href: "/atendimento",
    icon: Stethoscope,
    modulo: "ATENDIMENTO",
  },
  { label: "Contato", href: "/contato", icon: Contact, modulo: "CONTATO" },
];

const adminItems: MenuItem[] = [
  { label: "Usuários", href: "/admin/usuarios", icon: Users },
  { label: "Perfis e Permissões", href: "/admin/perfis", icon: Shield },
  { label: "Auditoria Admin", href: "/admin/auditoria", icon: History },
];

export function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const { user, loading, isAdmin, hasPermission } = useAuth();

  const visibleMenuItems = menuItems.filter((item) => {
    if (!item.modulo) return true;
    if (loading || !user) return false;
    return hasPermission(item.modulo, "VISUALIZAR");
  });

  const renderLink = (item: MenuItem) => {
    const Icon = item.icon;
    const active =
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        className={`sidebar-link ${active ? "active" : ""}`}
        aria-current={active ? "page" : undefined}
      >
        <Icon size={17} strokeWidth={2.2} />
        <span>{item.label}</span>
      </Link>
    );
  };

  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-logo">
          <Image
            src="/images/logo.png"
            alt="Logo do sistema"
            width={160}
            height={80}
            priority
            className="sidebar-logo"
          />
        </div>

        <div className="sidebar-brand-text">
          <span>Sistema de Gestão</span>
        </div>
      </div>

      <nav className="sidebar-nav overflow-y-auto">
        {visibleMenuItems.map(renderLink)}

        {isAdmin && (
          <div className="mt-4 border-t border-white/15 pt-4">
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-white/60">
              Administração
            </p>
            <div className="flex flex-col gap-1">
              {adminItems.map(renderLink)}
            </div>
          </div>
        )}
      </nav>

      <div className="sidebar-footer">
        <span>Portal do Colaborador</span>
        <small>Versão 1.0.0</small>
      </div>
    </aside>
  );
}
