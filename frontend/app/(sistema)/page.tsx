"use client";

import Link from "next/link";
import {
  ClipboardCheck,
  ClipboardList,
  History,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { ACCESS_ROLE_LABEL, USER_FUNCTION_LABEL } from "@/lib/auth";

export default function HomePage() {
  const { user, loading, isAdmin, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="card py-10 text-center text-sm text-slate-500">
        Carregando informações da sessão...
      </div>
    );
  }

  const quickCards = [
    {
      title: "Pacientes",
      description: "Cadastro, consulta e manutenção de pacientes.",
      href: "/pacientes",
      icon: UserPlus,
      visible: hasPermission("PACIENTES", "VISUALIZAR"),
    },
    {
      title: "Fila de Espera",
      description: "Acompanhamento de contatos, prioridades e encaminhamentos.",
      href: "/filaEspera",
      icon: ClipboardList,
      visible: hasPermission("FILA_ESPERA", "VISUALIZAR"),
    },
    {
      title: "Gestão de Triagens",
      description: "Registro de triagens, modalidades do CEPSI e equipes.",
      href: "/gestaoTriagens",
      icon: ClipboardCheck,
      visible: hasPermission("TRIAGENS", "VISUALIZAR"),
    },
    {
      title: "Usuários",
      description: "Gerenciamento de contas, acessos e funções do CEPSI.",
      href: "/admin/usuarios",
      icon: Users,
      visible: isAdmin,
    },
    {
      title: "Perfis e Permissões",
      description: "Configuração de perfis e permissões por módulo.",
      href: "/admin/perfis",
      icon: Shield,
      visible: isAdmin,
    },
    {
      title: "Auditoria Admin",
      description: "Consulta de operações administrativas registradas.",
      href: "/admin/auditoria",
      icon: History,
      visible: isAdmin,
    },
  ].filter((card) => card.visible);

  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="text-xl font-bold text-slate-900">
          Bem-vindo, {user?.nome ?? "Colaborador"}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Sessão autenticada como{" "}
          <strong>
            {user ? ACCESS_ROLE_LABEL[user.accessRole] : "Usuário"}
          </strong>
          {user?.perfil ? ` · Perfil: ${user.perfil.nome}` : ""}
        </p>

        {user && user.funcoes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {user.funcoes.map((fn) => (
              <span
                key={fn}
                className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800"
              >
                {USER_FUNCTION_LABEL[fn]}
              </span>
            ))}
          </div>
        )}
      </div>

      {quickCards.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="card group transition hover:border-[#176d89]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-[#176d89]">
                    <Icon size={20} />
                  </div>
                  <h2 className="font-bold text-slate-900 group-hover:text-[#176d89]">
                    {card.title}
                  </h2>
                </div>
                <p className="mt-3 text-sm text-slate-500">
                  {card.description}
                </p>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="card text-sm text-slate-600">
          Nenhum módulo foi habilitado para o seu perfil atual. Solicite ao
          administrador a atribuição de um perfil com permissões.
        </div>
      )}
    </div>
  );
}
