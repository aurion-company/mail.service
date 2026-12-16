"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AurionMailLogo } from "@/components/AurionMailLogo";
import { User, Lock, ArrowRight, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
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
        setError(data.error || "E-mail ou senha inválidos.");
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

  return (
    <div className="min-h-screen relative overflow-hidden aurion-animated-bg flex flex-col items-center justify-center p-4">
      {/* Orbs luminosos em movimento */}
      <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#8C0052]/30 blur-3xl aurion-orb-1" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#2563EB]/25 blur-3xl aurion-orb-2" />

      <div className="relative z-10 w-full max-w-md bg-slate-950/65 backdrop-blur-xl border border-white/15 rounded-3xl shadow-2xl p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <AurionMailLogo white />
          <p className="text-xs text-slate-300/80">
            Acesse sua caixa de entrada corporativa
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">E-mail</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@seudominio.com.br"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white placeholder:text-slate-400 text-sm outline-none focus:border-[#2563EB] focus:bg-white/10 transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Senha</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPass ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white placeholder:text-slate-400 text-sm outline-none focus:border-[#2563EB] focus:bg-white/10 transition-colors"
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
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-lg shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50"
          >
            {loading ? "Entrando..." : "Entrar no Webmail"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
