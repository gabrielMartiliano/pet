"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Eye,
  KeyRound,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminGuard } from "@/components/auth/admin-guard";
import { useAuth } from "@/components/auth/auth-provider";
import {
  ACCESS_ROLE_LABEL,
  AccessRole,
  AcaoPermissao,
  ModuloSistema,
  PASSWORD_POLICY_HINT,
  USER_FUNCTION_LABEL,
  USER_FUNCTION_OPTIONS,
  UserFunction,
  apiRequest,
  validateStrongPassword,
} from "@/lib/auth";

type ProfileOption = {
  id: string;
  nome: string;
  descricao?: string | null;
  ativo: boolean;
  permissoes?: Array<{ modulo: ModuloSistema; acao: AcaoPermissao }>;
};

type UserRow = {
  id: number;
  nome: string;
  email: string;
  accessRole: AccessRole;
  funcoes: UserFunction[];
  perfilId: string | null;
  ativo: boolean;
  loginAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  perfil: ProfileOption | null;
};

type UsersResponse = {
  data: UserRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  summary: {
    total: number;
    ativos: number;
    inativos: number;
    adminsAtivos: number;
  };
};

type UserFormState = {
  nome: string;
  email: string;
  password: string;
  accessRole: AccessRole;
  funcoes: UserFunction[];
  perfilId: string;
  ativo: boolean;
};

const EMPTY_FORM: UserFormState = {
  nome: "",
  email: "",
  password: "",
  accessRole: "USUARIO",
  funcoes: [],
  perfilId: "",
  ativo: true,
};

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR");
}

function UsuariosContent() {
  const { user: currentUser, refreshUser } = useAuth();

  const [rows, setRows] = useState<UserRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileOption[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    ativos: 0,
    inativos: 0,
    adminsAtivos: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filtros
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterRole, setFilterRole] = useState("");
  const [filterFunc, setFilterFunc] = useState("");
  const [filterPerfil, setFilterPerfil] = useState("");
  const [filterAtivo, setFilterAtivo] = useState("");
  const [page, setPage] = useState(1);

  // Modal criar/editar
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal detalhes
  const [detailsUser, setDetailsUser] = useState<UserRow | null>(null);

  // Modal redefinir senha
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetSaving, setResetSaving] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadProfiles = useCallback(async () => {
    try {
      const profilesRes = await apiRequest<{ data: ProfileOption[] }>(
        "/profiles",
      );
      setProfiles(profilesRes.data);
    } catch {
      // Mantém lista de perfis anterior se ocorrer erro transitório.
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "15");
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filterRole) params.set("accessRole", filterRole);
      if (filterFunc) params.set("funcao", filterFunc);
      if (filterPerfil) params.set("perfilId", filterPerfil);
      if (filterAtivo) params.set("ativo", filterAtivo);

      const usersRes = await apiRequest<UsersResponse>(
        `/users?${params.toString()}`,
      );

      setRows(usersRes.data);
      setPagination(usersRes.pagination);
      setSummary(usersRes.summary);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os usuários.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, filterRole, filterFunc, filterPerfil, filterAtivo]);

  const loadData = useCallback(async () => {
    await Promise.all([loadUsers(), loadProfiles()]);
  }, [loadUsers, loadProfiles]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadProfiles();
    });
    return () => {
      cancelled = true;
    };
  }, [loadProfiles]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadUsers();
    });
    return () => {
      cancelled = true;
    };
  }, [loadUsers]);

  function openCreateModal() {
    const activeProfiles = profiles.filter((p) => p.ativo);
    const defaultProfile =
      activeProfiles.find((p) => p.nome.toLowerCase() !== "administrador") ??
      activeProfiles[0];

    setEditingUser(null);
    setForm({
      ...EMPTY_FORM,
      perfilId: defaultProfile?.id ?? "",
    });
    setFormError("");
    setFormOpen(true);
  }

  function openEditModal(target: UserRow) {
    setEditingUser(target);
    // Preserva integralmente todas as funções já atribuídas ao usuário.
    setForm({
      nome: target.nome,
      email: target.email,
      password: "",
      accessRole: target.accessRole,
      funcoes: [...(target.funcoes ?? [])],
      perfilId: target.perfilId ?? "",
      ativo: target.ativo,
    });
    setFormError("");
    setFormOpen(true);
  }

  function toggleFunction(fn: UserFunction) {
    setForm((prev) => {
      const exists = prev.funcoes.includes(fn);
      return {
        ...prev,
        funcoes: exists
          ? prev.funcoes.filter((item) => item !== fn)
          : [...prev.funcoes, fn],
      };
    });
  }

  async function handleSubmitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError("");

    if (!form.nome.trim() || !form.email.trim()) {
      setFormError("Informe nome completo e e-mail.");
      return;
    }

    if (!editingUser) {
      const passwordValidation = validateStrongPassword(form.password);
      if (passwordValidation) {
        setFormError(passwordValidation);
        return;
      }
    }

    setSaving(true);
    try {
      if (editingUser) {
        await apiRequest(`/users/${editingUser.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            nome: form.nome.trim(),
            email: form.email.trim(),
            accessRole: form.accessRole,
            funcoes: form.funcoes,
            perfilId: form.perfilId || null,
            ativo: form.ativo,
          }),
        });
        toast.success("Usuário atualizado com sucesso.");
        if (editingUser.id === currentUser?.id) {
          await refreshUser();
        }
      } else {
        await apiRequest("/users", {
          method: "POST",
          body: JSON.stringify({
            nome: form.nome.trim(),
            email: form.email.trim(),
            password: form.password,
            accessRole: form.accessRole,
            funcoes: form.funcoes,
            perfilId: form.perfilId || null,
            ativo: form.ativo,
          }),
        });
        toast.success("Usuário cadastrado com sucesso.");
      }

      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro ao salvar usuário.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(target: UserRow) {
    try {
      await apiRequest(`/users/${target.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ ativo: !target.ativo }),
      });
      toast.success(
        target.ativo
          ? "Conta desativada com sucesso."
          : "Conta ativada com sucesso.",
      );
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erro ao alterar status da conta.",
      );
    }
  }

  function openResetModal(target: UserRow) {
    setResetTarget(target);
    setNewPassword("");
    setConfirmPassword("");
    setResetError("");
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget || resetSaving) return;
    setResetError("");

    const validation = validateStrongPassword(newPassword);
    if (validation) {
      setResetError(validation);
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("As senhas informadas não coincidem.");
      return;
    }

    setResetSaving(true);
    try {
      await apiRequest(`/users/${resetTarget.id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ password: newPassword }),
      });
      toast.success(`Credenciais de ${resetTarget.nome} redefinidas.`);
      setResetTarget(null);
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "Erro ao redefinir credenciais.",
      );
    } finally {
      setResetSaving(false);
    }
  }

  const activeProfiles = profiles.filter((p) => p.ativo);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Administração de Usuários
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cadastre contas, defina perfil administrativo, associe perfis de
            permissões e atribua funções operacionais do CEPSI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="btn-secondary text-sm"
          >
            <RefreshCw size={16} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary text-sm"
          >
            <Plus size={16} />
            Novo Usuário
          </button>
        </div>
      </div>

      {/* Resumo */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total de Contas
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {summary.total}
            </p>
          </div>
          <Users className="text-[#176d89]" size={24} />
        </div>
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Contas Ativas
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {summary.ativos}
            </p>
          </div>
          <UserCheck className="text-emerald-600" size={24} />
        </div>
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Contas Desativadas
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-700">
              {summary.inativos}
            </p>
          </div>
          <UserX className="text-rose-600" size={24} />
        </div>
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Admins Ativos
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-800">
              {summary.adminsAtivos}
            </p>
          </div>
          <ShieldCheck className="text-sky-700" size={24} />
        </div>
      </div>

      {/* Busca e Filtros */}
      <div className="card grid gap-3 md:grid-cols-5">
        <div className="relative md:col-span-2">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Buscar por nome ou e-mail..."
            className="form-input pl-9 text-sm"
          />
        </div>

        <select
          value={filterRole}
          onChange={(e) => {
            setPage(1);
            setFilterRole(e.target.value);
          }}
          className="form-input text-sm"
          aria-label="Filtrar por nível de acesso"
        >
          <option value="">Todos os acessos</option>
          <option value="ADMIN">Administrador</option>
          <option value="USUARIO">Usuário</option>
        </select>

        <select
          value={filterFunc}
          onChange={(e) => {
            setPage(1);
            setFilterFunc(e.target.value);
          }}
          className="form-input text-sm"
          aria-label="Filtrar por função CEPSI"
        >
          <option value="">Todas as funções CEPSI</option>
          {USER_FUNCTION_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={filterPerfil}
            onChange={(e) => {
              setPage(1);
              setFilterPerfil(e.target.value);
            }}
            className="form-input text-sm"
            aria-label="Filtrar por perfil de permissões"
          >
            <option value="">Perfis</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>

          <select
            value={filterAtivo}
            onChange={(e) => {
              setPage(1);
              setFilterAtivo(e.target.value);
            }}
            className="form-input text-sm"
            aria-label="Filtrar por status"
          >
            <option value="">Status</option>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabela */}
      <div className="card p-0 overflow-hidden">
        <div className="table-container overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Usuário</th>
                <th>Acesso</th>
                <th>Perfil de Permissões</th>
                <th>Funções CEPSI</th>
                <th>Status</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Carregando usuários...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Nenhum usuário encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <div className="font-semibold text-slate-900">
                        {row.nome}
                        {row.id === currentUser?.id && (
                          <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                            Você
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">{row.email}</div>
                    </td>

                    <td>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.accessRole === "ADMIN"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {ACCESS_ROLE_LABEL[row.accessRole]}
                      </span>
                    </td>

                    <td>
                      {row.perfil ? (
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                            row.perfil.ativo
                              ? "border-slate-200 bg-slate-50 text-slate-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }`}
                        >
                          {row.perfil.nome}
                          {!row.perfil.ativo ? " (inativo)" : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Sem perfil vinculado
                        </span>
                      )}
                    </td>

                    <td>
                      {row.funcoes.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.funcoes.map((fn) => (
                            <span
                              key={fn}
                              className="inline-flex rounded bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800"
                            >
                              {USER_FUNCTION_LABEL[fn]}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Nenhuma</span>
                      )}
                    </td>

                    <td>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.ativo
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {row.ativo ? "Ativo" : "Desativado"}
                      </span>
                    </td>

                    <td>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailsUser(row)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Consultar detalhes"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                          title="Editar usuário"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openResetModal(row)}
                          className="rounded-md border border-slate-200 p-1.5 text-amber-700 hover:bg-amber-50"
                          title="Redefinir credenciais"
                        >
                          <KeyRound size={15} />
                        </button>
                        <button
                          type="button"
                          disabled={row.id === currentUser?.id}
                          onClick={() => void handleToggleStatus(row)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          title={
                            row.id === currentUser?.id
                              ? "Não é possível desativar a própria conta"
                              : row.ativo
                                ? "Desativar conta"
                                : "Ativar conta"
                          }
                        >
                          <Power size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Página {pagination.page} de {pagination.totalPages} (
              {pagination.total} registros)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary min-h-8 px-3 py-1 text-xs disabled:opacity-50"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="btn-secondary min-h-8 px-3 py-1 text-xs disabled:opacity-50"
              >
                Próxima
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Criar / Editar Usuário */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingUser ? "Editar Usuário" : "Cadastrar Novo Usuário"}
              </h2>
              <button
                type="button"
                onClick={() => !saving && setFormOpen(false)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmitUser} className="mt-4 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="user-nome" className="form-label">
                    Nome completo
                  </label>
                  <input
                    id="user-nome"
                    type="text"
                    required
                    value={form.nome}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, nome: e.target.value }))
                    }
                    className="form-input text-sm"
                    placeholder="Ex.: Maria Silva"
                  />
                </div>

                <div>
                  <label htmlFor="user-email" className="form-label">
                    E-mail institucional
                  </label>
                  <input
                    id="user-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    className="form-input text-sm"
                    placeholder="usuario@uft.edu.br"
                  />
                </div>
              </div>

              {!editingUser && (
                <div>
                  <label htmlFor="user-password" className="form-label">
                    Senha inicial
                  </label>
                  <input
                    id="user-password"
                    type="password"
                    required
                    value={form.password}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, password: e.target.value }))
                    }
                    className="form-input text-sm"
                    placeholder="Defina uma senha forte"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {PASSWORD_POLICY_HINT}
                  </p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="user-access-role" className="form-label">
                    Perfil de acesso (seleção única)
                  </label>
                  <select
                    id="user-access-role"
                    value={form.accessRole}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        accessRole: e.target.value as AccessRole,
                      }))
                    }
                    className="form-input text-sm"
                  >
                    <option value="USUARIO">Usuário padrão (USUARIO)</option>
                    <option value="ADMIN">Administrador (ADMIN)</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    ADMIN libera o painel administrativo, mas não concede funções
                    clínicas automaticamente.
                  </p>
                </div>

                <div>
                  <label htmlFor="user-perfil" className="form-label">
                    Perfil de permissões por módulo
                  </label>
                  <select
                    id="user-perfil"
                    value={form.perfilId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, perfilId: e.target.value }))
                    }
                    className="form-input text-sm"
                  >
                    <option value="">Sem perfil vinculado</option>
                    {editingUser?.perfil && !editingUser.perfil.ativo && (
                      <option value={editingUser.perfil.id}>
                        {editingUser.perfil.nome} (inativo)
                      </option>
                    )}
                    {activeProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Define visualização, criação, edição e exclusão nos módulos.
                  </p>
                </div>
              </div>

              <div>
                <span className="form-label">
                  Funções operacionais no CEPSI (seleção múltipla — opcional)
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {USER_FUNCTION_OPTIONS.map((opt) => {
                    const checked = form.funcoes.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition ${
                          checked
                            ? "border-[#176d89] bg-sky-50/70"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFunction(opt.value)}
                          className="mt-1 h-4 w-4 accent-[#176d89]"
                        />
                        <div>
                          <div className="font-semibold text-slate-900">
                            {opt.label}
                          </div>
                          <div className="text-xs text-slate-500">
                            {opt.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Conta ativa
                  </div>
                  <div className="text-xs text-slate-500">
                    Contas desativadas são impedidas de autenticar e usar a API.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={form.ativo}
                  disabled={editingUser?.id === currentUser?.id}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, ativo: e.target.checked }))
                  }
                  className="h-5 w-5 accent-[#176d89]"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setFormOpen(false)}
                  className="btn-secondary text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary text-sm"
                >
                  {saving
                    ? "Salvando..."
                    : editingUser
                      ? "Salvar alterações"
                      : "Cadastrar usuário"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Consultar Usuário */}
      {detailsUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Detalhes do Usuário
              </h2>
              <button
                type="button"
                onClick={() => setDetailsUser(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="text-xs text-slate-500">Nome</span>
                  <p className="font-semibold text-slate-900">
                    {detailsUser.nome}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">E-mail</span>
                  <p className="font-semibold text-slate-900">
                    {detailsUser.email}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">
                    Perfil Administrativo
                  </span>
                  <p className="font-semibold">
                    {ACCESS_ROLE_LABEL[detailsUser.accessRole]}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Status</span>
                  <p className="font-semibold">
                    {detailsUser.ativo ? "Ativo" : "Desativado"}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Criado em</span>
                  <p>{formatDateTime(detailsUser.createdAt)}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Atualizado em</span>
                  <p>{formatDateTime(detailsUser.updatedAt)}</p>
                </div>
              </div>

              <div>
                <span className="text-xs text-slate-500">
                  Funções Operacionais no CEPSI
                </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {detailsUser.funcoes.length > 0 ? (
                    detailsUser.funcoes.map((fn) => (
                      <span
                        key={fn}
                        className="rounded bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800"
                      >
                        {USER_FUNCTION_LABEL[fn]}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">Nenhuma função</span>
                  )}
                </div>
              </div>

              <div>
                <span className="text-xs text-slate-500">
                  Perfil e Permissões Efetivas
                </span>
                <p className="mt-1 font-semibold text-slate-900">
                  {detailsUser.perfil?.nome ?? "Sem perfil vinculado"}
                </p>
                {detailsUser.perfil?.permissoes &&
                detailsUser.perfil.permissoes.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detailsUser.perfil.permissoes.map((perm, idx) => (
                      <span
                        key={`${perm.modulo}-${perm.acao}-${idx}`}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {perm.modulo}: {perm.acao}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">
                    Nenhuma permissão de módulo atribuída.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setDetailsUser(null)}
                className="btn-secondary text-sm"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Redefinir Credenciais */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Redefinir Credenciais
              </h2>
              <button
                type="button"
                onClick={() => !resetSaving && setResetTarget(null)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-600">
              Definindo nova senha para <strong>{resetTarget.nome}</strong> (
              {resetTarget.email}). Sessões anteriores serão encerradas
              automaticamente.
            </p>

            {resetError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {resetError}
              </div>
            )}

            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label htmlFor="reset-pass" className="form-label">
                  Nova senha
                </label>
                <input
                  id="reset-pass"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="form-input text-sm"
                />
                <p className="mt-1 text-xs text-slate-500">
                  {PASSWORD_POLICY_HINT}
                </p>
              </div>

              <div>
                <label htmlFor="reset-pass-confirm" className="form-label">
                  Confirmar nova senha
                </label>
                <input
                  id="reset-pass-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="form-input text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={resetSaving}
                  onClick={() => setResetTarget(null)}
                  className="btn-secondary text-sm"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resetSaving}
                  className="btn-primary text-sm"
                >
                  {resetSaving ? "Redefinindo..." : "Salvar nova senha"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminUsuariosPage() {
  return (
    <AdminGuard>
      <UsuariosContent />
    </AdminGuard>
  );
}
