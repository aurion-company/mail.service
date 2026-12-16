"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AurionMailLogo } from "@/components/AurionMailLogo";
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
} from "lucide-react";

interface AuthUser {
  email: string;
  name: string;
  role: "SUPER_ADMIN" | "USER";
  allowedMailboxes: string[];
}

interface TenantBranding {
  brandName: string | null;
  logoUrl: string | null;
}

interface AppShellProps {
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
  centerSlot?: React.ReactNode;
}

export function AppShell({ children, rightSlot, centerSlot }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [branding, setBranding] = useState<TenantBranding | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("mailhub-theme");
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      setDark(true);
    }
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
        if (data?.branding) setBranding(data.branding);
      })
      .catch(() => {});
  }, []);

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
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const isAdmin = user?.role === "SUPER_ADMIN";

  const adminNavItems = [
    { href: "/admin", label: "ADM Central", icon: LayoutDashboard, exact: true },
    { href: "/inbox", label: "Webmail", icon: Inbox, exact: false },
    { href: "/admin/domains", label: "Domínios", icon: Globe, exact: false },
    { href: "/admin/mailboxes", label: "Mailboxes", icon: Mail, exact: false },
    { href: "/admin/logs", label: "Disparos & API", icon: Activity, exact: false },
  ];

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
    </div>
  );
}
