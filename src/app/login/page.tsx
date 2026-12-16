"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AurionMailLogo } from "@/components/AurionMailLogo";
import { Mail, ShieldCheck, User, Lock, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@mailhub.local");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submitLogin = async (loginEmail: string, loginPass: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha ao autenticar.");
        return;
      }
      router.push(data.redirectTo || "/inbox");
      router.refresh();
    } catch {
      setError("Erro de conexão ao autenticar.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-sm p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <AurionMailLogo />
          <p className="text-xs text-[#64748B]">
            Acesse seu Webmail ou o Painel ADM Central
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#334155] dark:text-slate-300">
              E-mail
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@dominio.com.br"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#334155] dark:text-slate-300">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? "Entrando..." : "Entrar"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] text-center">
            Acesso Rápido (Testar Perfis)
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => submitLogin("admin@mailhub.local", "admin123")}
              className="flex flex-col items-center gap-1 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 hover:border-[#2563EB] hover:bg-[#EFF6FF]/50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <span className="text-xs font-bold text-[#0F172A] dark:text-white">ADM Central</span>
              <span className="text-[10px] text-[#64748B]">Acesso total</span>
            </button>
            <button
              type="button"
              onClick={() => submitLogin("contato@moovatickets.com.br", "moova123")}
              className="flex flex-col items-center gap-1 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700 hover:border-[#2563EB] hover:bg-[#EFF6FF]/50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
            >
              <Mail className="w-4 h-4 text-[#15803D]" />
              <span className="text-xs font-bold text-[#0F172A] dark:text-white">Cliente MOOVA</span>
              <span className="text-[10px] text-[#64748B]">Só Webmail</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
