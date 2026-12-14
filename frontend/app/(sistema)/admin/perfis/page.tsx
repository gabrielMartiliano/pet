"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, Shield, Users, X } from "lucide-react";
import { toast } from "sonner";
import { AdminGuard } from "@/components/auth/admin-guard";
import { useAuth } from "@/components/auth/auth-provider";
import {
  AcaoPermissao,
  ModuloSistema,
  PermissionItem,
  apiRequest,
} from "@/lib/auth";

type CatalogModule = {
  modulo: ModuloSistema;
  label: string;
  descricao: string;
  acoes: AcaoPermissao[];
};

type CatalogResponse = {
  modulos: CatalogModule[];
  acoes: Array<{ acao: AcaoPermissao; label: string }>;
};

type ProfileRow = {
  id: string;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  createdAt: string;
  updatedAt: string;
  permissoes: PermissionItem[];
  _count: { usuarios: number };
};

function PerfisContent() {
  const { refreshUser } = useAuth();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [selectedPerms, setSelectedPerms] = useState<PermissionItem[]>([]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profilesRes, catalogRes] = await Promise.all([
        apiRequest<{ data: ProfileRow[] }>("/profiles"),
        apiRequest<CatalogResponse>("/profiles/catalog"),
      ]);
      setProfiles(profilesRes.data);
      setCatalog(catalogRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar os perfis de acesso.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setNome("");
    setDescricao("");
    setAtivo(true);
    setSelectedPerms([]);
    setFormError("");
    setModalOpen(true);
  }

  function openEdit(row: ProfileRow) {
    setEditing(row);
    setNome(row.nome);
    setDescricao(row.descricao ?? "");
    setAtivo(row.ativo);
    setSelectedPerms([...(row.permissoes ?? [])]);
    setFormError("");
    setModalOpen(true);
  }

  function hasPerm(modulo: ModuloSistema, acao: AcaoPermissao) {
    return selectedPerms.some(
      (item) => item.modulo === modulo && item.acao === acao,
    );
  }

  function togglePerm(modulo: ModuloSistema, acao: AcaoPermissao) {
    setSelectedPerms((prev) => {
      const exists = prev.some(
        (item) => item.modulo === modulo && item.acao === acao,
      );
      if (exists) {
        return prev.filter(
          (item) => !(item.modulo === modulo && item.acao === acao),
        );
      }
      return [...prev, { modulo, acao }];
    });
  }

  function toggleModuleRow(mod: CatalogModule) {
    const allChecked = mod.acoes.every((acao) => hasPerm(mod.modulo, acao));
    setSelectedPerms((prev) => {
      const withoutMod = prev.filter((item) => item.modulo !== mod.modulo);
      if (allChecked) return withoutMod;
      return [
        ...withoutMod,
        ...mod.acoes.map((acao) => ({ modulo: mod.modulo, acao })),
      ];
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setFormError("");

    if (!nome.trim()) {
      setFormError("Informe o nome do perfil.");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/profiles/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            nome: nome.trim(),
            descricao: descricao.trim(),
            ativo,
            permissoes: selectedPerms,
          }),
        });
        toast.success("Perfil e permissões atualizados.");
      } else {
        await apiRequest("/profiles", {
          method: "POST",
          body: JSON.stringify({
            nome: nome.trim(),
            descricao: descricao.trim(),
            ativo,
            permissoes: selectedPerms,
          }),
        });
        toast.success("Perfil criado com sucesso.");
      }

      setModalOpen(false);
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro ao salvar perfil.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Perfis de Acesso e Permissões
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure os perfis de acesso e defina permissões granulares de
            visualização, criação, edição e exclusão por módulo.
          </p>
        </div>

        <div className="flex gap-2">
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
            onClick={openCreate}
            className="btn-primary text-sm"
          >
            <Plus size={16} />
            Novo Perfil
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="card py-10 text-center text-sm text-slate-500">
          Carregando perfis...
        </div>
      ) : profiles.length === 0 ? (
        <div className="card py-10 text-center text-sm text-slate-500">
          Nenhum perfil cadastrado ainda.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {profiles.map((profile) => (
            <div key={profile.id} className="card flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 text-[#176d89]">
                      <Shield size={18} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900">
                        {profile.nome}
                      </h3>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          profile.ativo
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {profile.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEdit(profile)}
                    className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    title="Editar perfil e permissões"
                  >
                    <Pencil size={15} />
                  </button>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  {profile.descricao || "Sem descrição cadastrada."}
                </p>

                <div className="mt-4 flex flex-wrap gap-1">
                  {profile.permissoes.slice(0, 8).map((perm, idx) => (
                    <span
                      key={`${perm.modulo}-${perm.acao}-${idx}`}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                    >
                      {perm.modulo}: {perm.acao}
                    </span>
                  ))}
                  {profile.permissoes.length > 8 && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      +{profile.permissoes.length - 8} permissões
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Users size={14} />
                  {profile._count.usuarios} usuário(s)
                </span>
                <span>{profile.permissoes.length} permissão(ões)</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Perfil */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editing
                  ? `Editar Perfil: ${editing.nome}`
                  : "Criar Novo Perfil de Acesso"}
              </h2>
              <button
                type="button"
                onClick={() => !saving && setModalOpen(false)}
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

            <form onSubmit={handleSubmit} className="mt-4 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-nome" className="form-label">
                    Nome do perfil
                  </label>
                  <input
                    id="profile-nome"
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="form-input text-sm"
                    placeholder="Ex.: Recepção, Profissional de Saúde"
                  />
                </div>

                <div className="flex items-end">
                  <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5">
                    <span className="text-sm font-semibold text-slate-800">
                      Perfil ativo
                    </span>
                    <input
                      type="checkbox"
                      checked={ativo}
                      onChange={(e) => setAtivo(e.target.checked)}
                      className="h-5 w-5 accent-[#176d89]"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="profile-desc" className="form-label">
                  Descrição
                </label>
                <input
                  id="profile-desc"
                  type="text"
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="form-input text-sm"
                  placeholder="Descreva a finalidade deste perfil de acesso"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="form-label mb-0">
                    Matriz de Permissões por Módulo
                  </span>
                  <span className="text-xs text-slate-500">
                    {selectedPerms.length} selecionada(s)
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table>
                    <thead>
                      <tr>
                        <th>Módulo</th>
                        {catalog?.acoes.map((acaoItem) => (
                          <th key={acaoItem.acao} className="text-center">
                            {acaoItem.label}
                          </th>
                        ))}
                        <th className="text-right">Linha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {catalog?.modulos.map((mod) => {
                        const allRowChecked = mod.acoes.every((a) =>
                          hasPerm(mod.modulo, a),
                        );
                        return (
                          <tr key={mod.modulo}>
                            <td>
                              <div className="font-semibold text-slate-900">
                                {mod.label}
                              </div>
                              <div className="text-xs text-slate-500">
                                {mod.descricao}
                              </div>
                            </td>
                            {catalog.acoes.map((acaoItem) => {
                              const supported = mod.acoes.includes(
                                acaoItem.acao,
                              );
                              return (
                                <td
                                  key={acaoItem.acao}
                                  className="text-center"
                                >
                                  {supported ? (
                                    <input
                                      type="checkbox"
                                      checked={hasPerm(
                                        mod.modulo,
                                        acaoItem.acao,
                                      )}
                                      onChange={() =>
                                        togglePerm(mod.modulo, acaoItem.acao)
                                      }
                                      className="h-4 w-4 accent-[#176d89]"
                                      aria-label={`${mod.label} - ${acaoItem.label}`}
                                    />
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="text-right">
                              <button
                                type="button"
                                onClick={() => toggleModuleRow(mod)}
                                className="text-xs font-semibold text-[#176d89] hover:underline"
                              >
                                {allRowChecked ? "Limpar" : "Todas"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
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
                    : editing
                      ? "Salvar perfil"
                      : "Criar perfil"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminPerfisPage() {
  return (
    <AdminGuard>
      <PerfisContent />
    </AdminGuard>
  );
}
