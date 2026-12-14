"use client";

import Image from "next/image";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, Mail, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;

    setIsLoading(true);
    setErrorMsg("");

    try {
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
      if (!backendUrl) {
        throw new Error("O endereço do servidor não foi configurado.");
      }

      const response = await fetch(`${backendUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const raw = await response.text();
      let data: { message?: string | string[] } = {};
      try {
        data = raw ? (JSON.parse(raw) as { message?: string | string[] }) : {};
      } catch {
        data = { message: raw };
      }

      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(", ")
          : data?.message;
        throw new Error(message || "Não foi possível entrar. Verifique suas credenciais.");
      }

      const nextParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const safeNext =
        nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//")
          ? nextParam
          : "/";

      router.refresh();
      router.push(safeNext);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Ocorreu um erro ao tentar acessar o sistema."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#071b2b] text-slate-800">
      {/* Fundo institucional */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-sky-700/20 blur-3xl" />
        <div className="absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-2 bg-[#0875a5]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="mb-7 flex w-full justify-center">
          {/* Mantém a marca principal já utilizada pelo sistema */}
          <Image
            src="/images/logo.png"
            alt="PET-Saúde"
            width={260}
            height={100}
            priority
            className="h-auto max-h-24 w-auto max-w-[230px] object-contain"
          />
        </div>

        <section className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/10 bg-white shadow-2xl shadow-black/30 md:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#075078] via-[#064567] to-[#062e49] p-9 text-white md:flex">
            <div className="absolute -right-20 -top-16 h-64 w-64 rounded-full border-[32px] border-white/5" />
            <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full border-[36px] border-teal-300/10" />
            <div className="relative">
              <span className="inline-flex rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-sky-100">
                Plataforma institucional
              </span>
              <h1 className="mt-8 text-3xl font-bold leading-tight">
                Gestão integrada de atendimento
              </h1>
              <p className="mt-4 max-w-sm text-sm leading-6 text-sky-100/85">
                Ambiente de apoio à organização dos atendimentos, pacientes e
                atividades do PET-Saúde.
              </p>
            </div>
            <div className="relative mt-12 border-t border-white/15 pt-5">
              <p className="text-xs font-medium uppercase tracking-wider text-sky-200">
                Acesso seguro
              </p>
              <p className="mt-1 text-sm text-white/80">
                Sistema destinado a usuários autorizados.
              </p>
            </div>
          </aside>

          <div className="p-6 sm:p-10 lg:p-12">
            <div className="mb-8">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#0875a5]">
                Bem-vindo
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                Acessar o sistema
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Entre com suas credenciais institucionais para continuar.
              </p>
            </div>

            {errorMsg && (
              <div
                className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                role="alert"
                aria-live="assertive"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">
                  E-mail
                </label>
                <div className="relative">
                  <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="username"
                    disabled={isLoading}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="usuario@instituicao.edu.br"
                    aria-invalid={!!errorMsg}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0875a5] focus:bg-white focus:ring-4 focus:ring-sky-100 disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">
                  Senha
                </label>
                <div className="relative">
                  <LockKeyhole size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    disabled={isLoading}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Digite sua senha"
                    aria-invalid={!!errorMsg}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#0875a5] focus:bg-white focus:ring-4 focus:ring-sky-100 disabled:opacity-60"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || !email.trim() || !password}
                className="flex w-full items-center justify-center rounded-xl bg-[#075078] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-sky-900/15 transition hover:bg-[#063f60] focus:outline-none focus:ring-4 focus:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Autenticando...
                  </span>
                ) : (
                  "Entrar no sistema"
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs leading-5 text-slate-400">
              Acesso restrito a usuários cadastrados e autorizados.
            </p>
          </div>
        </section>
      </div>

      {/* Marcas institucionais no rodapé */}
      <footer className="relative border-t border-white/10 bg-black/90 px-4 py-5">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-center gap-5 sm:flex-row sm:gap-12">
          <Image
            src="/images/logo-uft.png"
            alt="Universidade Federal do Tocantins"
            width={360}
            height={100}
            className="h-auto w-[220px] object-contain sm:w-[260px]"
          />
          <div className="hidden h-12 w-px bg-white/20 sm:block" />
          <Image
            src="/images/logo-pet-saude.png"
            alt="PET-Saúde Informação e Saúde Digital"
            width={360}
            height={100}
            className="h-auto w-[230px] object-contain sm:w-[280px]"
          />
        </div>
      </footer>
    </main>
  );
}
