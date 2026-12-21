"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AurionMailLogo } from "@/components/AurionMailLogo";
import { ObsidianShell } from "@/components/ObsidianShell";
import {
  Mail,
  Globe,
  Inbox,
  Activity,
  Moon,
  Sun,
  Server,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Sparkles,
  ClipboardList,
  Megaphone,
  Flame,
} from "lucide-react";

interface AuthUser {
  email: string;
  name: string;
  role: "SUPER_ADMIN" | "USER";
  allowedMailboxes: string[];
  mustChangePassword?: boolean;
}

interface TenantBranding {
  brandName: string | null;
  logoUrl: string | null;
}

// Cache em memória no cliente para evitar flicker/pulo do menu ao trocar de página
let cachedUser: AuthUser | null = null;
let cachedBranding: TenantBranding | null = null;
let cachedUiStyle: "mailflare" | "obsidian" | null = null;

interface AppShellProps {
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
  centerSlot?: React.ReactNode;
}

export function AppShell({ children, rightSlot, centerSlot }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [uiStyle, setUiStyle] = useState<"mailflare" | "obsidian">(
    () => cachedUiStyle || "mailflare"
  );
  const [user, setUser] = useState<AuthUser | null>(() => cachedUser);
  const [branding, setBranding] = useState<TenantBranding | null>(() => cachedBranding);
  const [newPwd, setNewPwd] = useState("");
  const [confirmNewPwd, setConfirmNewPwd] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  const handleForcedPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 8) {
      setPwdError("A nova senha precisa ter no mínimo 8 caracteres.");
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setPwdError("As senhas não coincidem.");
      return;
    }
    setSavingPwd(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: newPwd, confirmPassword: confirmNewPwd }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdError(data.error || "Erro ao alterar senha.");
        return;
      }
      setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
      setNewPwd("");
      setConfirmNewPwd("");
    } finally {
      setSavingPwd(false);
    }
  };

  useEffect(() => {
    const savedStyle = localStorage.getItem("aurionmail-ui-style");
    if (savedStyle === "obsidian") {
      cachedUiStyle = "obsidian";
      setUiStyle("obsidian");
      document.documentElement.classList.add("dark");
      setDark(true);
    } else {
      cachedUiStyle = "mailflare";
      const saved = localStorage.getItem("mailhub-theme");
      if (saved === "dark") {
        document.documentElement.classList.add("dark");
        setDark(true);
      }
    }
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          cachedUser = data.user;
          setUser(data.user);
        }
        if (data?.branding !== undefined) {
          cachedBranding = data.branding;
          setBranding(data.branding);
        }
      })
      .catch(() => {});
  }, []);

  const toggleUiStyle = () => {
    const next = uiStyle === "mailflare" ? "obsidian" : "mailflare";
    cachedUiStyle = next;
    setUiStyle(next);
    localStorage.setItem("aurionmail-ui-style", next);
    if (next === "obsidian") {
      document.documentElement.classList.add("dark");
      setDark(true);
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (next) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("mailhub-theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("mailhub-theme", "light");
    }
  };

  const handleLogout = async () => {
    cachedUser = null;
    cachedBranding = null;
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const isAdmin = user?.role === "SUPER_ADMIN";

  const adminNavItems = [
    { href: "/admin", label: "ADM Central", icon: LayoutDashboard, exact: true },
    { href: "/inbox", label: "Webmail", icon: Inbox, exact: false },
    { href: "/admin/domains", label: "Domínios", icon: Globe, exact: false },
    { href: "/admin/mailboxes", label: "Caixas", icon: Mail, exact: false },
    { href: "/admin/logs", label: "Disparos & API", icon: Activity, exact: false },
    { href: "/admin/campaigns", label: "Campanhas", icon: Megaphone, exact: false },
    { href: "/admin/leads", label: "Leads & CSV", icon: Flame, exact: false },
    { href: "/admin/audit", label: "Auditoria", icon: ClipboardList, exact: false },
  ];

  if (isAdmin && uiStyle === "obsidian") {
    return (
      <>
        <ObsidianShell
          user={user}
          branding={branding}
          rightSlot={rightSlot}
          centerSlot={centerSlot}
          onSwitchDesign={toggleUiStyle}
          onLogout={handleLogout}
        >
          {children}
        </ObsidianShell>
        {user?.mustChangePassword && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <form
              onSubmit={handleForcedPasswordChange}
              className="bg-[#111114] border border-[#232327] rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
            >
              <div>
                <h3 className="text-lg font-bold text-white">Defina sua Nova Senha</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Por segurança, altere sua senha inicial antes de acessar o Webmail de{" "}
                  <strong>{user.email}</strong>.
                </p>
              </div>
              {pwdError && (
                <div className="p-3 rounded-xl bg-red-500/15 text-red-300 text-xs font-medium">
                  {pwdError}
                </div>
              )}
              <div className="space-y-3">
                <input
                  type="password"
                  required
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                  placeholder="Nova senha (mín. 8 caracteres)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/5 text-white text-sm outline-none focus:border-[#2B85FF]"
                />
                <input
                  type="password"
                  required
                  value={confirmNewPwd}
                  onChange={(e) => setConfirmNewPwd(e.target.value)}
                  placeholder="Repetir nova senha"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-white/5 text-white text-sm outline-none focus:border-[#2B85FF]"
                />
              </div>
              <button
                type="submit"
                disabled={savingPwd}
                className="w-full py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-[#09090B] text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {savingPwd ? "Salvando..." : "Salvar Nova Senha e Continuar"}
              </button>
            </form>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120]">
      <header className="h-14 sticky top-0 z-30 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-slate-800 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href={isAdmin ? "/admin" : "/inbox"} className="flex items-center group">
            {!isAdmin && branding?.logoUrl ? (
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={branding.logoUrl}
                  alt={branding.brandName || "Webmail"}
                  className="h-8 max-w-[160px] object-contain"
                />
                {branding.brandName && (
                  <span className="font-bold text-sm text-[#0F172A] dark:text-white">
                    {branding.brandName}
                  </span>
                )}
              </div>
            ) : !isAdmin && branding?.brandName ? (
              <span className="font-extrabold text-base tracking-tight text-[#0F172A] dark:text-white">
                {branding.brandName}
              </span>
            ) : (
              <AurionMailLogo compact />
            )}
          </Link>

          {isAdmin && (
            <nav className="hidden md:flex items-center gap-1">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-400"
                        : "text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {centerSlot && <div className="flex-1 max-w-xl hidden lg:block">{centerSlot}</div>}

        <div className="flex items-center gap-2">
          {rightSlot}
          {isAdmin && (
            <a
              href={
                process.env.NEXT_PUBLIC_SNAPPYMAIL_URL ||
                "http://46.224.103.31:8888"
              }
              target="_blank"
              rel="noreferrer"
              title="Abrir SnappyMail (porta 8888)"
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#0F172A] bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              <Server className="w-3.5 h-3.5 text-[#2563EB]" />
              SnappyMail
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>
          )}
          {isAdmin && (
            <button
              onClick={toggleUiStyle}
              title="Alternar para o design Obsidian (estilo AeroBox)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#0F172A] dark:text-zinc-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-[#E2E8F0] dark:border-zinc-700 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2B85FF]" />
              Obsidian
            </button>
          )}
          <button
            onClick={toggleTheme}
            title={dark ? "Modo Claro" : "Modo Escuro"}
            className="p-2 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            onClick={handleLogout}
            title="Sair"
            className="p-2 rounded-lg text-[#64748B] hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col">{children}</main>

      {/* Modal obrigatório de troca de senha no primeiro login */}
      {user?.mustChangePassword && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleForcedPasswordChange}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
                Defina sua Nova Senha
              </h3>
              <p className="text-xs text-[#64748B] mt-1">
                Por segurança, altere sua senha inicial antes de acessar o Webmail de{" "}
                <strong>{user.email}</strong>.
              </p>
            </div>
            {pwdError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">
                {pwdError}
              </div>
            )}
            <div className="space-y-3">
              <input
                type="password"
                required
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Nova senha (mín. 8 caracteres)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <input
                type="password"
                required
                value={confirmNewPwd}
                onChange={(e) => setConfirmNewPwd(e.target.value)}
                placeholder="Repetir nova senha"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              type="submit"
              disabled={savingPwd}
              className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingPwd ? "Salvando..." : "Salvar Nova Senha e Continuar"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
