"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { AdminGuard } from "@/components/auth/admin-guard";
import { apiRequest } from "@/lib/auth";

type AuditRow = {
  id: string;
  autorId: number;
  autorNome: string;
  alvoTipo: string;
  alvoId: string;
  acao: string;
  detalhes: Record<string, unknown> | null;
  createdAt: string;
};

type AuditResponse = {
  data: AuditRow[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

function AuditoriaContent() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [alvoTipo, setAlvoTipo] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (alvoTipo) params.set("alvoTipo", alvoTipo);

      const res = await apiRequest<AuditResponse>(
        `/admin/audit?${params.toString()}`,
      );
      setRows(res.data);
      setPagination(res.pagination);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar o registro de auditoria.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, alvoTipo]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Auditoria Administrativa
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Histórico de cadastros, alterações de perfil/funções, ativações,
            desativações e redefinições de credenciais.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="btn-secondary text-sm"
        >
          <RefreshCw size={16} />
          Atualizar
        </button>
      </div>

      <div className="card grid gap-3 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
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
            placeholder="Buscar por autor, ação ou ID..."
            className="form-input pl-9 text-sm"
          />
        </div>

        <select
          value={alvoTipo}
          onChange={(e) => {
            setPage(1);
            setAlvoTipo(e.target.value);
          }}
          className="form-input text-sm"
        >
          <option value="">Todos os alvos</option>
          <option value="USUARIO">Usuário</option>
          <option value="PERFIL">Perfil</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="card p-0 overflow-hidden">
        <div className="table-container overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Data / Hora</th>
                <th>Autor</th>
                <th>Ação</th>
                <th>Alvo</th>
                <th>Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Carregando auditoria...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Nenhuma operação administrativa registrada ainda.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap text-xs text-slate-600">
                      {new Date(row.createdAt).toLocaleString("pt-BR")}
                    </td>
                    <td>
                      <div className="font-semibold text-slate-900">
                        {row.autorNome}
                      </div>
                      <div className="text-xs text-slate-500">
                        ID #{row.autorId}
                      </div>
                    </td>
                    <td>
                      <span className="inline-flex rounded bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-900">
                        {row.acao}
                      </span>
                    </td>
                    <td className="text-xs text-slate-700">
                      {row.alvoTipo} ({row.alvoId})
                    </td>
                    <td className="max-w-md text-xs text-slate-600">
                      {row.detalhes ? (
                        <pre className="whitespace-pre-wrap break-all font-mono text-[11px] text-slate-600">
                          {JSON.stringify(row.detalhes, null, 2)}
                        </pre>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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
    </div>
  );
}

export default function AdminAuditoriaPage() {
  return (
    <AdminGuard>
      <AuditoriaContent />
    </AdminGuard>
  );
}
