"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import {
  Search,
  Plus,
  CheckCircle2,
  KeyRound,
  Trash2,
  ExternalLink,
} from "lucide-react";

interface MailboxItem {
  id: string;
  email: string;
  displayName: string;
  type: "PERSONAL" | "SHARED";
  role: "OWNER" | "TEAM_INBOX" | "SYSTEM";
  status: "ACTIVE" | "SUSPENDED";
  quotaMb: number;
  usedMb: number;
  domainName: string;
}

export default function MailboxesPage() {
  const [mailboxes, setMailboxes] = useState<MailboxItem[]>([]);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [type, setType] = useState<"PERSONAL" | "SHARED">("PERSONAL");
  const [role, setRole] = useState<"OWNER" | "TEAM_INBOX" | "SYSTEM">("OWNER");
  const [password, setPassword] = useState("");
  const [ssoAlert, setSsoAlert] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/mailboxes")
      .then((r) => r.json())
      .then((data) => setMailboxes(data.mailboxes || []));
  }, []);

  const filtered = mailboxes.filter(
    (m) =>
      m.email.toLowerCase().includes(search.toLowerCase()) ||
      m.displayName.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/mailboxes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, displayName, type, role, password }),
    });
    if (res.ok) {
      const data = await res.json();
      setMailboxes((prev) => [data.mailbox, ...prev]);
      setModalOpen(false);
      setEmail("");
      setDisplayName("");
      setPassword("");
    }
  };

  const handleGenerateSso = async (mbxEmail: string) => {
    const res = await fetch("/api/v1/sso-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mailbox: mbxEmail }),
    });
    const data = await res.json();
    if (data.loginUrl) {
      navigator.clipboard.writeText(data.loginUrl);
      setSsoAlert(`Link SSO (válido por 60s) copiado: ${data.loginUrl}`);
      setTimeout(() => setSsoAlert(null), 5000);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Excluir esta caixa de entrada?")) return;
    await fetch(`/api/admin/mailboxes?id=${id}`, { method: "DELETE" });
    setMailboxes((prev) => prev.filter((m) => m.id !== id));
  };

  const initials = (name: string) =>
    name
      .split(" ")
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <AppShell>
      <div className="max-w-5xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              Mailboxes
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Crie caixas pessoais, compartilhadas e de sistema sincronizadas com o Stalwart.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar mailbox..."
                className="pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova Caixa
            </button>
          </div>
        </div>

        {ssoAlert && (
          <div className="p-3.5 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-medium flex items-center justify-between">
            <span>{ssoAlert}</span>
          </div>
        )}

        <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] bg-slate-50/70 dark:bg-slate-900/50">
                <th className="px-5 py-3.5">Mailbox</th>
                <th className="px-5 py-3.5">Tipo</th>
                <th className="px-5 py-3.5">Função</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-sm">
              {filtered.map((m) => (
                <tr
                  key={m.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-[#EFF6FF] dark:bg-blue-950 text-[#1D4ED8] dark:text-blue-300 font-bold text-xs flex items-center justify-center">
                        {initials(m.displayName)}
                      </div>
                      <div>
                        <p className="font-semibold text-[#0F172A] dark:text-white">
                          {m.displayName}
                        </p>
                        <p className="text-xs text-[#64748B]">{m.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        m.type === "PERSONAL"
                          ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950 dark:text-blue-300"
                          : "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300"
                      }`}
                    >
                      {m.type === "PERSONAL" ? "Pessoal" : "Compartilhada"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs font-medium text-[#475569] dark:text-slate-300">
                    {m.role === "OWNER"
                      ? "Owner"
                      : m.role === "TEAM_INBOX"
                      ? "Team Inbox"
                      : "System"}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Ativo
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleGenerateSso(m.email)}
                        title="Gerar link SSO (60s)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#2563EB]" />
                        SSO
                      </button>
                      <a
                        href={`/inbox?mailbox=${encodeURIComponent(m.email)}`}
                        title="Abrir no Webmail"
                        className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => handleDelete(m.id)}
                        title="Excluir"
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              Nova Caixa de Entrada
            </h3>
            <div className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ex: comercial@moovatickets.com.br"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Nome de exibição (ex: Comercial MOOVA)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as "PERSONAL" | "SHARED")}
                  className="px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none"
                >
                  <option value="PERSONAL">Pessoal</option>
                  <option value="SHARED">Compartilhada</option>
                </select>
                <select
                  value={role}
                  onChange={(e) =>
                    setRole(e.target.value as "OWNER" | "TEAM_INBOX" | "SYSTEM")
                  }
                  className="px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none"
                >
                  <option value="OWNER">Owner</option>
                  <option value="TEAM_INBOX">Team Inbox</option>
                  <option value="SYSTEM">System</option>
                </select>
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha inicial (sincronizada no Stalwart)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
              >
                Criar Caixa
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
