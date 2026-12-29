"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AurionMailLogo } from "@/components/AurionMailLogo";
import {
  LayoutDashboard,
  Inbox,
  Globe,
  Mail,
  Activity,
  Folder,
  Cloud,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Zap,
  Sparkles,
  FileText,
  Star,
  Send,
  Trash2,
  Archive,
  ClipboardList,
  Shield,
  Megaphone,
  Flame,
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

interface ObsidianShellProps {
  children: React.ReactNode;
  user: AuthUser | null;
  branding: TenantBranding | null;
  rightSlot?: React.ReactNode;
  centerSlot?: React.ReactNode;
  onSwitchDesign: () => void;
  onLogout: () => void;
}

let cachedCollapsed = false;

export function ObsidianShell({
  children,
  user,
  branding,
  rightSlot,
  centerSlot,
  onSwitchDesign,
  onLogout,
}: ObsidianShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(() => cachedCollapsed);
  const [foldersOpen, setFoldersOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const toggleCollapsed = () => {
    const next = !collapsed;
    cachedCollapsed = next;
    setCollapsed(next);
  };

  const isAdmin = user?.role === "SUPER_ADMIN";

  const mainMenu = isAdmin
    ? [
        { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
        { href: "/inbox", label: "Webmail", icon: Inbox, exact: false },
        { href: "/admin/domains", label: "Domínios", icon: Globe, exact: false },
        { href: "/admin/mailboxes", label: "Caixas", icon: Mail, exact: false },
        { href: "/admin/logs", label: "Disparos & API", icon: Activity, exact: false },
        { href: "/admin/campaigns", label: "Campanhas", icon: Megaphone, exact: false },
        { href: "/admin/leads", label: "Leads & CSV", icon: Flame, exact: false },
        { href: "/admin/audit", label: "Auditoria", icon: ClipboardList, exact: false },
      ]
    : [
        { href: "/inbox", label: "Entrada", icon: Inbox, exact: false },
        { href: "/inbox?folder=starred", label: "Com Estrela", icon: Star, exact: false },
        { href: "/inbox?folder=sent", label: "Enviados", icon: Send, exact: false },
        { href: "/inbox?folder=archived", label: "Arquivados", icon: Archive, exact: false },
        { href: "/inbox?folder=trash", label: "Lixeira", icon: Trash2, exact: false },
      ];

  const initials = (user?.name || "AU")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="h-screen overflow-hidden bg-[#09090B] text-zinc-100 flex p-2 gap-2.5">
      {/* Sidebar Obsidian (Estilo AeroBox) */}
      <aside
        className={`${
          collapsed ? "w-[74px]" : "w-[260px]"
        } h-full min-h-0 shrink-0 bg-[#111114] border border-[#232327] rounded-[20px] flex flex-col justify-between transition-all duration-200 overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.55)]`}
      >
        <div className="flex flex-col min-h-0 overflow-y-auto flex-1 [scrollbar-width:thin] [scrollbar-color:#27272a_transparent]">
          {/* Topo: Brand + Collapse / Expand */}
          <div
            className={`${
              collapsed ? "px-2 py-2.5 flex-col gap-2" : "px-3.5 py-2.5 justify-between"
            } flex items-center border-b border-white/[0.05] shrink-0`}
          >
            {!collapsed ? (
              <>
                <Link href={isAdmin ? "/admin" : "/inbox"} className="flex items-center">
                  {!isAdmin && branding?.logoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={branding.logoUrl}
                      alt={branding.brandName || "Webmail"}
                      className="h-7 max-w-[140px] object-contain"
                    />
                  ) : (
                    <AurionMailLogo compact white />
                  )}
                </Link>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  title="Recolher menu"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleCollapsed}
                  title="Expandir menu"
                  className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#232329] to-[#17171B] border border-white/[0.1] hover:border-[#2B85FF]/60 flex items-center justify-center text-white shadow-sm transition-all cursor-pointer"
                >
                  <PanelLeftOpen className="w-4 h-4 text-[#2B85FF]" />
                </button>
              </>
            )}
          </div>

          {/* Card de Perfil do Usuário (AeroBox User Pill Interativo) */}
          {!collapsed && (
            <div className="px-3 pt-2.5">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="w-full p-2 rounded-xl bg-[#18181C] hover:bg-[#1E1E24] border border-white/[0.07] hover:border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#2B85FF] via-[#6D0042] to-[#8C0052] text-white font-bold text-[11px] flex items-center justify-center shrink-0 shadow-sm">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {user?.name || "AurionMail"}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {user?.email || "conectado"}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform duration-150 ${
                    profileOpen ? "rotate-180 text-white" : ""
                  }`}
                />
              </button>

              {profileOpen && (
                <div className="mt-2 p-2 rounded-2xl bg-[#16161B] border border-white/[0.09] shadow-xl space-y-1 text-xs">
                  <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-white/[0.06] mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Shield className="w-3 h-3 text-[#2B85FF]" />
                      {isAdmin ? "Super Admin" : "Usuário"}
                    </span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                  </div>
                  <Link
                    href="/inbox"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors"
                  >
                    <Inbox className="w-3.5 h-3.5 text-zinc-400" />
                    Abrir Webmail
                  </Link>
                  {isAdmin && (
                    <Link
                      href="/admin/audit"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#2B85FF]" />
                      Logs de Auditoria
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSwitchDesign();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-zinc-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#2B85FF]" />
                    Alternar Tema Clássico
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sair da Conta
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MAIN MENU */}
          <div className="px-3 pt-3">
            {!collapsed && (
              <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 border-b border-white/[0.05] mb-1.5">
                Menu Principal
              </p>
            )}

            <nav className="space-y-0.5">
              {mainMenu.map((item) => {
                const Icon = item.icon;
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    className={`relative flex items-center ${
                      collapsed ? "justify-center px-0" : "px-2.5"
                    } py-1.5 rounded-lg text-[12.5px] font-medium transition-all ${
                      active
                        ? "bg-gradient-to-b from-[#232329] to-[#1A1A1F] text-white border border-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_rgba(0,0,0,0.35)]"
                        : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-white" : "text-zinc-500"}`} />
                    {!collapsed && <span className="ml-2.5 truncate">{item.label}</span>}
                    {active && !collapsed && (
                      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-[#2B85FF] shadow-[0_0_10px_#2B85FF]" />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* FOLDERS TREE (Estilo AeroBox com linhas conectoras e ícones dourados) */}
          {!collapsed && (
            <div className="px-3 pt-3">
              <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500 border-b border-white/[0.05] mb-1.5">
                Pastas & Infra
              </p>

              <div className="space-y-0.5 text-[12.5px]">
                {/* Grupo 1: Servidor VPS 1 */}
                <button
                  type="button"
                  onClick={() => setFoldersOpen(!foldersOpen)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Folder className="w-4 h-4 text-[#B48C50] fill-[#B48C50]/25" />
                    <span className="truncate">Gestão 360</span>
                  </span>
                  {foldersOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                  )}
                </button>

                {foldersOpen && (
                  <div className="ml-4 pl-3 border-l border-white/[0.08] space-y-1 py-0.5">
                    <Link
                      href="/admin/domains"
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                    >
                      <Folder className="w-3.5 h-3.5 text-[#B48C50] fill-[#B48C50]/20" />
                      <span className="text-xs">Domínios DNS</span>
                    </Link>
                    <Link
                      href="/admin/mailboxes"
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                    >
                      <FileText className="w-3.5 h-3.5 text-rose-400" />
                      <span className="text-xs">Caixas Ativas</span>
                    </Link>
                    <Link
                      href="/admin/audit"
                      className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-colors ${
                        pathname === "/admin/audit"
                          ? "bg-white/[0.07] text-white font-medium"
                          : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-[#2B85FF]" />
                      <span className="text-xs">Logs de Auditoria</span>
                    </Link>
                  </div>
                )}

                {/* Grupo 2: Cloud R2 */}
                <button
                  type="button"
                  onClick={() => setCloudOpen(!cloudOpen)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Cloud className="w-4 h-4 text-[#2B85FF] fill-[#2B85FF]/25" />
                    <span className="truncate">Cloudflare R2</span>
                  </span>
                  {cloudOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                  )}
                </button>

                {cloudOpen && (
                  <div className="ml-4 pl-3 border-l border-white/[0.08] space-y-1 py-0.5">
                    <div className="flex items-center gap-2.5 px-2 py-1 rounded-lg text-zinc-400 text-xs">
                      <Folder className="w-3.5 h-3.5 text-[#B48C50] fill-[#B48C50]/20" />
                      <span>mail-aurionservice</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé: Folder-Tab Storage Card (Assinatura visual do AeroBox) */}
        <div className="p-3 pt-2 space-y-2 shrink-0">
          {!collapsed && (
            <div className="relative pt-3.5">
              {/* Aba de pasta no topo esquerdo */}
              <div className="absolute top-0 left-0 h-5 px-2.5 rounded-t-lg bg-[#1B1B20] border-t border-x border-white/[0.12] flex items-center gap-1.5 text-[10.5px] font-semibold text-zinc-200 z-10">
                <Cloud className="w-3 h-3 text-white fill-white/80" />
                Cloud R2
              </div>
              {/* Corpo do card com borda metálica */}
              <div className="relative rounded-xl rounded-tl-none bg-[#17171B] border border-white/[0.12] p-2.5 pt-3 space-y-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <p className="text-[10.5px] text-zinc-400 leading-snug">
                  Anexos protegidos no bucket S3 da VPS 1.
                </p>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="text-zinc-200 font-medium">1.4 GB de 10 GB grátis</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                    <div className="h-full w-[16%] rounded-full bg-[#2B85FF] shadow-[0_0_8px_#2B85FF]" />
                  </div>
                </div>
                <Link
                  href="/admin/mailboxes"
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-white hover:bg-zinc-200 text-[#09090B] text-[11px] font-bold transition-colors shadow-sm"
                >
                  <Zap className="w-3 h-3 fill-[#09090B]" />
                  Gerenciar Cotas
                </Link>
              </div>
            </div>
          )}

          {/* Trocar Design + Sair */}
          <div
            className={`flex ${
              collapsed ? "flex-col items-center gap-1.5" : "items-center justify-between gap-1.5"
            } pt-1.5 border-t border-white/[0.06]`}
          >
            <button
              type="button"
              onClick={onSwitchDesign}
              title="Voltar para o design Mailflare"
              className={`${
                collapsed ? "w-9 h-9 p-0" : "flex-1 py-1 px-2"
              } inline-flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2B85FF]" />
              {!collapsed && "Tema Clássico"}
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Sair"
              className={`${
                collapsed ? "w-9 h-9 p-0" : "p-1.5"
              } inline-flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer`}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Área Principal Obsidian */}
      <div className="flex-1 min-w-0 h-full min-h-0 bg-[#111114] border border-[#232327] rounded-[20px] flex flex-col overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
        {(centerSlot || rightSlot) && (
          <header className="h-12 px-4 border-b border-white/[0.06] flex items-center justify-between gap-4 shrink-0">
            <div className="flex-1 max-w-xl">{centerSlot}</div>
            <div className="flex items-center gap-2.5">{rightSlot}</div>
          </header>
        )}
        <main className="flex-1 min-h-0 flex flex-col overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
