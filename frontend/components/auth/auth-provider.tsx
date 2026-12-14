"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  AccessRole,
  AcaoPermissao,
  ApiError,
  AuthUser,
  ModuloSistema,
  UserFunction,
  apiRequest,
} from "@/lib/auth";

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  error: string;
  isAdmin: boolean;
  hasRole: (role: AccessRole) => boolean;
  hasFunction: (...functions: UserFunction[]) => boolean;
  hasPermission: (modulo: ModuloSistema, acao: AcaoPermissao) => boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshUser = useCallback(async () => {
    try {
      setError("");
      const data = await apiRequest<{ user: AuthUser }>("/auth/me");
      setUser(data.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        // Limpa o cookie HttpOnly revogado/inválido antes de enviar ao /login
        // para evitar loop de redirecionamento com o proxy.ts.
        try {
          await apiRequest("/auth/logout", { method: "POST" });
        } catch {
          // Ignora falha ao limpar cookie e prossegue para o login.
        }
        router.replace(
          `/login?next=${encodeURIComponent(pathnameRef.current || "/")}`,
        );
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível verificar sua sessão.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void refreshUser();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Mesmo em erro de rede, limpa estado local e envia ao login.
    } finally {
      setUser(null);
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  const value = useMemo<AuthContextValue>(() => {
    const isAdmin = user?.accessRole === "ADMIN";
    return {
      user,
      loading,
      error,
      isAdmin,
      hasRole: (role) => user?.accessRole === role,
      hasFunction: (...functions) =>
        Boolean(
          user?.funcoes?.some((funcao) => functions.includes(funcao)),
        ),
      hasPermission: (modulo, acao) =>
        Boolean(
          user?.permissoes?.some(
            (perm) => perm.modulo === modulo && perm.acao === acao,
          ),
        ),
      refreshUser,
      logout,
    };
  }, [user, loading, error, refreshUser, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser utilizado dentro de AuthProvider.");
  }
  return context;
}
