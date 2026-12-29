"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  Search,
  Plus,
  CheckCircle2,
  KeyRound,
  Trash2,
  ExternalLink,
  Pencil,
  Wand2,
  Copy,
  Check,
  Eye,
  EyeOff,
  X,
  HardDrive,
  RefreshCw,
} from "lucide-react";

interface MailboxItem {
  id: string;
  email: string;
  displayName: string;
  type: "PERSONAL" | "SHARED";
  role: "SYSTEM" | "USER" | "PAYING_CLIENT" | "AURION" | string;
  status: "ACTIVE" | "SUSPENDED";
  quotaMb: number;
  usedMb: number;
  mustChangePassword?: boolean;
  domainName: string;
}

interface DomainOption {
  id: string;
  name: string;
}

const QUOTA_OPTIONS = [
  { label: "1 GB", mb: 1024 },
  { label: "2 GB", mb: 2048 },
  { label: "5 GB", mb: 5120 },
  { label: "10 GB", mb: 10240 },
  { label: "20 GB", mb: 20480 },
  { label: "50 GB", mb: 51200 },
];

function generateSecurePassword(length = 14): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
  let result = "";
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  for (let i = 0; i < length; i++) {
    result += chars[arr[i] % chars.length];
  }
  return result;
}

function formatRolePt(role: string): string {
  switch (role) {
    case "SYSTEM":
      return "Do Sistema";
    case "PAYING_CLIENT":
      return "Cliente Pagante";
    case "AURION":
      return "Aurion";
    case "USER":
    case "OWNER":
    case "TEAM_INBOX":
    default:
      return "Usuário";
  }
}

function formatQuotaGb(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB`;
  return `${mb} MB`;
}

export default function MailboxesPage() {
  const [mailboxes, setMailboxes] = useState<MailboxItem[]>([]);
  const [domains, setDomains] = useState<DomainOption[]>([]);
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  // Modal Criar
  const [createOpen, setCreateOpen] = useState(false);
  const [prefix, setPrefix] = useState("");
  const [selectedDomain, setSelectedDomain] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [type, setType] = useState<"PERSONAL" | "SHARED">("PERSONAL");
  const [role, setRole] = useState<string>("USER");
  const [quotaMb, setQuotaMb] = useState<number>(5120);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal Editar / Resetar Senha
  const [editTarget, setEditTarget] = useState<MailboxItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<"PERSONAL" | "SHARED">("PERSONAL");
  const [editRole, setEditRole] = useState<string>("USER");
  const [editStatus, setEditStatus] = useState<"ACTIVE" | "SUSPENDED">("ACTIVE");
  const [editQuotaMb, setEditQuotaMb] = useState<number>(5120);
  const [resetPass, setResetPass] = useState("");
  const [resetPassConfirm, setResetPassConfirm] = useState("");
  const [editMustChange, setEditMustChange] = useState(true);
  const [editError, setEditError] = useState<string | null>(null);

  // Modal SSO
  const [ssoModal, setSsoModal] = useState<{ email: string; url: string } | null>(null);
  const [copiedSso, setCopiedSso] = useState(false);
  const [syncingStalwart, setSyncingStalwart] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSyncFromStalwart = async () => {
    setSyncingStalwart(true);
    setSyncFeedback(null);
    try {
      const res = await fetch("/api/admin/sync-stalwart", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.synced) {
        setSyncFeedback({ type: "success", text: data.message });
        await loadData();
      } else {
        setSyncFeedback({
          type: "error",
          text: data.error || "Não foi possível sincronizar com o Stalwart.",
        });
      }
    } finally {
      setSyncingStalwart(false);
    }
  };

  const loadData = async () => {
    const [mRes, dRes] = await Promise.all([
      fetch("/api/admin/mailboxes"),
      fetch("/api/admin/domains"),
    ]);
    const mData = await mRes.json();
    const dData = await dRes.json();
    setMailboxes(mData.mailboxes || []);
    const domList: DomainOption[] = dData.domains || [];
    setDomains(domList);
    if (domList.length > 0 && !selectedDomain) {
      setSelectedDomain(domList[0].name);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const availableDomainNames = Array.from(
    new Set(
      [...domains.map((d) => d.name), ...mailboxes.map((m) => m.domainName || m.email.split("@")[1])]
        .filter(Boolean)
    )
  ).sort();

  const filtered = mailboxes.filter((m) => {
    const dom = m.domainName || m.email.split("@")[1];
    if (domainFilter !== "all" && dom !== domainFilter) return false;
    if (roleFilter !== "all" && m.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.email.toLowerCase().includes(q) ||
        m.displayName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleGenerateCreatePass = () => {
    const pwd = generateSecurePassword(14);
    setPassword(pwd);
    setConfirmPassword(pwd);
    setShowPass(true);
  };

  const handleGenerateResetPass = () => {
    const pwd = generateSecurePassword(14);
    setResetPass(pwd);
    setResetPassConfirm(pwd);
    setShowPass(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanPrefix = prefix.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
    if (!cleanPrefix || !selectedDomain) {
      setFormError("Informe o prefixo e selecione um domínio cadastrado.");
      return;
    }
    if (password.length < 8) {
      setFormError("A senha precisa ter no mínimo 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setFormError("As senhas digitadas não coincidem.");
      return;
    }

    setSaving(true);
    try {
      const fullEmail = `${cleanPrefix}@${selectedDomain}`;
      const res = await fetch("/api/admin/mailboxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: fullEmail,
          displayName: displayName.trim() || cleanPrefix,
          type,
          role,
          quotaMb,
          password,
          mustChangePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Erro ao criar caixa de entrada.");
        return;
      }
      setMailboxes((prev) => [data.mailbox, ...prev]);
      setCreateOpen(false);
      setPrefix("");
      setDisplayName("");
      setPassword("");
      setConfirmPassword("");
      setShowPass(false);
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (m: MailboxItem) => {
    setEditTarget(m);
    setEditName(m.displayName);
    setEditType(m.type);
    setEditRole(m.role);
    setEditStatus(m.status);
    setEditQuotaMb(m.quotaMb);
    setResetPass("");
    setResetPassConfirm("");
    setEditMustChange(true);
    setEditError(null);
    setShowPass(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);

    if (resetPass) {
      if (resetPass.length < 8) {
        setEditError("A nova senha precisa ter no mínimo 8 caracteres.");
        return;
      }
      if (resetPass !== resetPassConfirm) {
        setEditError("As senhas de redefinição não coincidem.");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/mailboxes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editTarget.id,
          displayName: editName.trim(),
          type: editType,
          role: editRole,
          status: editStatus,
          quotaMb: editQuotaMb,
          newPassword: resetPass || undefined,
          mustChangePassword: resetPass ? editMustChange : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Erro ao atualizar caixa.");
        return;
      }
      setMailboxes((prev) =>
        prev.map((m) => (m.id === editTarget.id ? data.mailbox : m))
      );
      setEditTarget(null);
    } finally {
      setSaving(false);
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
      setCopiedSso(false);
      setSsoModal({ email: mbxEmail, url: data.loginUrl });
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<MailboxItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = (id: string) => {
    const found = mailboxes.find((m) => m.id === id) || null;
    setDeleteTarget(found);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/admin/mailboxes?id=${deleteTarget.id}`, { method: "DELETE" });
      setMailboxes((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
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
      <div className="max-w-6xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              Caixas de Entrada
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Crie e gerencie contas pessoais, de equipe e de sistema com cota de espaço e acesso SSO.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-medium text-[#0F172A] dark:text-slate-200 outline-none focus:border-[#2563EB] cursor-pointer"
            >
              <option value="all">Todos os domínios</option>
              {availableDomainNames.map((dom) => (
                <option key={dom} value={dom}>
                  {dom}
                </option>
              ))}
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-medium text-[#0F172A] dark:text-slate-200 outline-none focus:border-[#2563EB] cursor-pointer"
            >
              <option value="all">Todas as funções</option>
              <option value="SYSTEM">Do Sistema</option>
              <option value="AURION">Aurion</option>
              <option value="USER">Usuário</option>
              <option value="PAYING_CLIENT">Cliente Pagante</option>
            </select>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar caixa de entrada..."
                className="pl-9 pr-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-sm outline-none focus:border-[#2563EB]"
              />
            </div>
            <button
              onClick={handleSyncFromStalwart}
              disabled={syncingStalwart}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0F172A] dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#2563EB] ${
                  syncingStalwart ? "animate-spin" : ""
                }`}
              />
              {syncingStalwart ? "Sincronizando..." : "Sincronizar do Stalwart"}
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova Caixa
            </button>
          </div>
        </div>

        {syncFeedback && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold border ${
              syncFeedback.type === "success"
                ? "bg-[#DCFCE7] text-[#15803D] border-emerald-200"
                : "bg-[#FEE2E2] text-[#B91C1C] border-red-200"
            }`}
          >
            {syncFeedback.text}
          </div>
        )}

        <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] bg-slate-50/70 dark:bg-slate-900/50">
                <th className="px-5 py-3.5">Caixa de Entrada</th>
                <th className="px-5 py-3.5">Tipo</th>
                <th className="px-5 py-3.5">Função</th>
                <th className="px-5 py-3.5">Cota</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[#64748B]">
                    Nenhuma caixa de entrada cadastrada. Clique em <strong>+ Nova Caixa</strong> para começar.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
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
                      {formatRolePt(m.role)}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-[#475569] dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <HardDrive className="w-3.5 h-3.5 text-[#64748B]" />
                        {formatQuotaGb(m.quotaMb)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      {m.status === "ACTIVE" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Ativo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C]">
                          Suspenso
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => handleGenerateSso(m.email)}
                          title="Gerar acesso direto (SSO 60s)"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] dark:text-blue-400 dark:hover:bg-blue-950/40 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          SSO
                        </button>
                        <button
                          onClick={() => openEditModal(m)}
                          title="Editar caixa / cota / resetar senha"
                          className="p-1.5 rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(m.id)}
                          title="Excluir caixa"
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Criar Nova Caixa */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
                Nova Caixa de Entrada
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">
                {formError}
              </div>
            )}

            <div className="space-y-3">
              {/* Prefixo + @ + Domínio cadastrado */}
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Endereço de E-mail
                </label>
                <div className="flex items-center rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden focus-within:border-[#2563EB]">
                  <input
                    type="text"
                    required
                    value={prefix}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      setPrefix(v.includes("@") ? v.split("@")[0] : v);
                    }}
                    placeholder="ex: comercial"
                    className="w-1/2 px-3.5 py-2.5 text-sm bg-transparent outline-none"
                  />
                  <span className="px-2 text-sm font-bold text-[#64748B]">@</span>
                  <select
                    required
                    value={selectedDomain}
                    onChange={(e) => setSelectedDomain(e.target.value)}
                    className="w-1/2 px-2.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 outline-none border-l border-[#E2E8F0] dark:border-slate-700"
                  >
                    {domains.length === 0 ? (
                      <option value="">Cadastre um domínio primeiro</option>
                    ) : (
                      domains.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Nome de Exibição
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  name="mailbox-display-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="ex: Comercial Gestão 360"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Tipo
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as "PERSONAL" | "SHARED")}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    <option value="PERSONAL">Pessoal</option>
                    <option value="SHARED">Compartilhada</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Função
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    <option value="USER">Usuário</option>
                    <option value="PAYING_CLIENT">Cliente Pagante</option>
                    <option value="AURION">Aurion</option>
                    <option value="SYSTEM">Do Sistema</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Cota de Espaço
                  </label>
                  <select
                    value={quotaMb}
                    onChange={(e) => setQuotaMb(Number(e.target.value))}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    {QUOTA_OPTIONS.map((q) => (
                      <option key={q.mb} value={q.mb}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Senha + Repetir + Gerar Senha Segura */}
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300">
                    Senha Inicial
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateCreatePass}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Gerar senha segura
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="relative">
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Senha (mín. 8 caracteres)"
                      className="w-full pl-3 pr-9 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repetir senha"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#475569] dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Exigir que o usuário troque a senha no primeiro login
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || domains.length === 0}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Criando..." : "Criar Caixa"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Editar Caixa & Resetar Senha */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
                  Editar Caixa de Entrada
                </h3>
                <p className="text-xs text-[#64748B]">{editTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">
                {editError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Nome de Exibição
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Tipo
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as "PERSONAL" | "SHARED")}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    <option value="PERSONAL">Pessoal</option>
                    <option value="SHARED">Compartilhada</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Função
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    <option value="USER">Usuário</option>
                    <option value="PAYING_CLIENT">Cliente Pagante</option>
                    <option value="AURION">Aurion</option>
                    <option value="SYSTEM">Do Sistema</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Cota de Espaço
                  </label>
                  <select
                    value={editQuotaMb}
                    onChange={(e) => setEditQuotaMb(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    {QUOTA_OPTIONS.map((q) => (
                      <option key={q.mb} value={q.mb}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as "ACTIVE" | "SUSPENDED")}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                  >
                    <option value="ACTIVE">Ativo</option>
                    <option value="SUSPENDED">Suspenso</option>
                  </select>
                </div>
              </div>

              {/* Resetar Senha */}
              <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300">
                    Resetar Senha (deixe vazio para manter atual)
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateResetPass}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Gerar senha segura
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type={showPass ? "text" : "password"}
                    value={resetPass}
                    onChange={(e) => setResetPass(e.target.value)}
                    placeholder="Nova senha (opcional)"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type={showPass ? "text" : "password"}
                    value={resetPassConfirm}
                    onChange={(e) => setResetPassConfirm(e.target.value)}
                    placeholder="Repetir nova senha"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                  />
                </div>
                {resetPass && (
                  <label className="flex items-center gap-2 text-xs text-[#475569] dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editMustChange}
                      onChange={(e) => setEditMustChange(e.target.checked)}
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Exigir troca de senha no próximo login
                  </label>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Salvando..." : "Salvar Alterações"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Link SSO Funcional */}
      {ssoModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#2563EB]" />
                Acesso Direto SSO (60 segundos)
              </h3>
              <button
                onClick={() => setSsoModal(null)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">
              Link temporário autenticado para abrir o Webmail de{" "}
              <strong className="text-[#0F172A] dark:text-white">{ssoModal.email}</strong> sem digitar senha:
            </p>
            <code className="block text-[11px] bg-slate-100 dark:bg-slate-900 p-3 rounded-xl break-all text-[#334155] dark:text-slate-300">
              {ssoModal.url}
            </code>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(ssoModal.url);
                  setCopiedSso(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedSso ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSso ? "Copiado!" : "Copiar Link"}
              </button>
              <a
                href={ssoModal.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold"
              >
                Abrir Webmail Agora
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir Caixa de Entrada"
        description="Esta conta de e-mail será removida do painel AurionMail e não poderá mais fazer login ou gerar links SSO."
        targetLabel={deleteTarget?.email}
        confirmText="Sim, excluir caixa"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
