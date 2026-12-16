"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AurionMailLogo } from "@/components/AurionMailLogo";
import { ShieldCheck, Lock, User, ArrowRight, Eye, EyeOff } from "lucide-react";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Credenciais administrativas inválidas.");
        return;
      }
      if (data.user?.role !== "SUPER_ADMIN") {
        setError("Esta conta não possui permissão de ADM Central.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Erro de conexão ao autenticar.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden aurion-admin-bg flex flex-col items-center justify-center p-4">
      {/* Orbs exclusivos do Portal ADM (vinho/magenta Aurion) */}
      <div className="pointer-events-none absolute -top-24 -right-24 w-[26rem] h-[26rem] rounded-full bg-[#9A005B]/35 blur-3xl aurion-orb-1" />
      <div className="pointer-events-none absolute -bottom-28 -left-24 w-96 h-96 rounded-full bg-purple-700/25 blur-3xl aurion-orb-2" />

      <div className="relative z-10 w-full max-w-md bg-[#0E0914]/80 backdrop-blur-xl border border-fuchsia-500/25 rounded-3xl shadow-2xl shadow-fuchsia-950/50 overflow-hidden">
        {/* Faixa superior identificando que é o Portal ADM Central */}
        <div className="px-6 py-2.5 bg-gradient-to-r from-[#8C0052] via-[#6D0042] to-[#341E55] flex items-center justify-between text-[11px] font-bold uppercase tracking-widest text-white">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Acesso Restrito · ADM Central
          </span>
          <span className="text-white/75 font-mono">VPS 1</span>
        </div>

        <div className="p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <AurionMailLogo white />
            <div className="pt-1">
              <h1 className="text-base font-bold text-white">
                Console Administrativo
              </h1>
              <p className="text-xs text-slate-300/75 mt-0.5">
                Gestão de domínios, caixas de entrada, DNS Cloudflare e disparos
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-medium text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">
                E-mail do Administrador
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-fuchsia-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@gestaocomercial360.com.br"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white placeholder:text-slate-400 text-sm outline-none focus:border-fuchsia-500 focus:bg-white/10 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Senha</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-fuchsia-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white placeholder:text-slate-400 text-sm outline-none focus:border-fuchsia-500 focus:bg-white/10 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#8C0052] to-[#6D0042] hover:from-[#A30060] hover:to-[#8C0052] text-white text-sm font-semibold shadow-lg shadow-fuchsia-900/40 transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? "Validando acesso..." : "Entrar no ADM Central"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="pt-2 border-t border-white/10 text-center">
            <Link
              href="/login"
              className="text-xs text-slate-400 hover:text-white transition-colors"
            >
              ← Ir para o login de Webmail (Clientes)
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
