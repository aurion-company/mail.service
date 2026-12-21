"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  Megaphone,
  Plus,
  Play,
  Pause,
  Trash2,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Send,
  X,
  Zap,
  ShieldCheck,
  ShieldAlert,
  SearchCheck,
} from "lucide-react";

interface SuppressionItem {
  id: string;
  email: string;
  reason: string;
  source: string;
  errorMsg: string | null;
  createdAt: string;
}

interface CampaignItem {
  id: string;
  name: string;
  fromEmail: string;
  replyTo: string | null;
  subject: string;
  htmlBody: string;
  status: "DRAFT" | "RUNNING" | "PAUSED" | "COMPLETED" | "CANCELLED";
  ratePerMin: number;
  unsubscribeUrl: string | null;
  totalCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
}

interface MailboxOpt {
  id: string;
  email: string;
  displayName: string;
}

const RATE_PRESETS = [
  { value: 10, label: "10 / min", desc: "IP Aquecimento (mais seguro)" },
  { value: 30, label: "30 / min", desc: "Recomendado (1.800/hora)" },
  { value: 60, label: "60 / min", desc: "Rápido (3.600/hora)" },
  { value: 100, label: "100 / min", desc: "Alto volume (6.000/hora)" },
];

export default function AdminCampaignsPage() {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [mailboxes, setMailboxes] = useState<MailboxOpt[]>([]);
  const [suppressions, setSuppressions] = useState<SuppressionItem[]>([]);
  const [activeTab, setActiveTab] = useState<"campaigns" | "antibounce">("campaigns");
  const [antiBounceNotice, setAntiBounceNotice] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [testResult, setTestResult] = useState<{
    email: string;
    valid: boolean;
    code: string;
    reason?: string;
    suggestion?: string;
  } | null>(null);
  const [manualBlockEmail, setManualBlockEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampaignItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Modal Nova Campanha
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [fromEmail, setFromEmail] = useState("admin@gestaocomercial360.com.br");
  const [subject, setSubject] = useState("");
  const [ratePerMin, setRatePerMin] = useState(30);
  const [unsubscribeUrl, setUnsubscribeUrl] = useState("");
  const [recipientsText, setRecipientsText] = useState("");
  const [htmlBody, setHtmlBody] = useState(
    `<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">\n  <h2 style="color:#0f172a;margin:0 0 12px;">Olá, {{nome}}!</h2>\n  <p style="color:#334155;line-height:1.6;">Temos um aviso importante sobre o seu evento.</p>\n  <p style="color:#64748b;font-size:12px;margin-top:24px;">Enviado via AurionMail.</p>\n</div>`
  );
  const [startNow, setStartNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, mRes, sRes] = await Promise.all([
        fetch("/api/admin/campaigns"),
        fetch("/api/admin/mailboxes"),
        fetch("/api/admin/suppressions"),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCampaigns(cData.campaigns || []);
      }
      if (sRes.ok) {
        const sData = await sRes.json();
        setSuppressions(sData.suppressions || []);
      }
      if (mRes.ok) {
        const mData = await mRes.json();
        const mbxList: MailboxOpt[] = mData.mailboxes || [];
        setMailboxes(mbxList);
        if (mbxList.length > 0 && !mbxList.some((m) => m.email === fromEmail)) {
          const preferred = mbxList.find((m) => m.email.startsWith("admin@")) || mbxList[0];
          setFromEmail(preferred.email);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // Pre-preenche Nova Campanha se veio do Filtro de Leads Quentes (/admin/leads)
    try {
      const raw = sessionStorage.getItem("aurionmail_prefill_campaign");
      if (raw && typeof window !== "undefined" && window.location.search.includes("prefill=hot")) {
        const parsed = JSON.parse(raw);
        if (parsed?.recipientsText) {
          setName(parsed.name || "Campanha — Leads Quentes");
          setRecipientsText(parsed.recipientsText);
          if (parsed.subject) setSubject(parsed.subject);
          if (parsed.htmlBody) setHtmlBody(parsed.htmlBody);
          setModalOpen(true);
        }
        sessionStorage.removeItem("aurionmail_prefill_campaign");
      }
    } catch {
      // ignora
    }
    const poll = setInterval(() => {
      fetch("/api/admin/campaigns")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.campaigns) setCampaigns(d.campaigns);
        })
        .catch(() => {});
    }, 10_000);
    return () => clearInterval(poll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parsedEmailCount = useMemo(() => {
    const matches = recipientsText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    return new Set(matches.map((e) => e.toLowerCase())).size;
  }, [recipientsText]);

  const estimatedMinutes = useMemo(() => {
    if (parsedEmailCount === 0) return 0;
    return Math.max(1, Math.ceil(parsedEmailCount / ratePerMin));
  }, [parsedEmailCount, ratePerMin]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      setRecipientsText((prev) => (prev.trim() ? `${prev.trim()}\n${content}` : content));
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (parsedEmailCount === 0) {
      setFormError("Adicione pelo menos 1 e-mail válido na lista de destinatários.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          fromEmail,
          subject,
          htmlBody,
          ratePerMin,
          unsubscribeUrl: unsubscribeUrl.trim() || null,
          recipientsText,
          startNow,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Erro ao criar campanha.");
        return;
      }
      if (data.antiBounce?.blockedCount > 0) {
        setAntiBounceNotice(
          `Anti-Bounce protegeu seu IP: ${data.antiBounce.blockedCount} e-mail(s) inválido(s)/bloqueado(s) foram removidos automaticamente. ${data.antiBounce.validCount} válidos entraram na fila.`
        );
      } else {
        setAntiBounceNotice(null);
      }
      setModalOpen(false);
      setName("");
      setSubject("");
      setRecipientsText("");
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleValidateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setTestingEmail(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/suppressions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "validate", email: testEmail.trim() }),
      });
      const data = await res.json();
      if (data.result) setTestResult(data.result);
    } finally {
      setTestingEmail(false);
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualBlockEmail.trim()) return;
    const res = await fetch("/api/admin/suppressions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add", email: manualBlockEmail.trim(), reason: "MANUAL" }),
    });
    if (res.ok) {
      setManualBlockEmail("");
      await loadAll();
    }
  };

  const handleRemoveSuppression = async (id: string) => {
    await fetch(`/api/admin/suppressions?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setSuppressions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCampaignAction = async (id: string, action: "pause" | "resume" | "tick") => {
    setBusyId(id);
    try {
      await fetch("/api/admin/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/admin/campaigns?id=${deleteTarget.id}`, { method: "DELETE" });
      setCampaigns((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const stats = useMemo(() => {
    const active = campaigns.filter((c) => c.status === "RUNNING").length;
    const totalSent = campaigns.reduce((acc, c) => acc + c.sentCount, 0);
    const totalPending = campaigns.reduce(
      (acc, c) => acc + Math.max(0, c.totalCount - c.sentCount - c.failedCount),
      0
    );
    const totalFailed = campaigns.reduce((acc, c) => acc + c.failedCount, 0);
    return { active, totalSent, totalPending, totalFailed };
  }, [campaigns]);

  const statusPill = (status: CampaignItem["status"]) => {
    switch (status) {
      case "RUNNING":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-500 border border-blue-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
            Disparando
          </span>
        );
      case "PAUSED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
            <Clock className="w-3 h-3" />
            Pausada
          </span>
        );
      case "COMPLETED":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
            <CheckCircle2 className="w-3 h-3" />
            Concluída
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-500/15 text-zinc-400 border border-zinc-500/30">
            {status}
          </span>
        );
    }
  };

  return (
    <AppShell>
      <div className="max-w-7xl w-full mx-auto px-6 py-7 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-500">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Campanhas & Disparos em Massa
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Envio cadenciado via Stalwart (VPS 1) com proteção de reputação de IP, fila automática e List-Unsubscribe.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova Campanha
            </button>
          </div>
        </div>

        {/* Abas: Campanhas | Anti-Bounce & Supressão */}
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/[0.08] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("campaigns")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "campaigns"
                ? "bg-[#2563EB] text-white shadow-sm"
                : "bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400"
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            Campanhas ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("antibounce")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "antibounce"
                ? "bg-[#2563EB] text-white shadow-sm"
                : "bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Anti-Bounce & Supressão ({suppressions.length})
          </button>
        </div>

        {antiBounceNotice && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {antiBounceNotice}
            </span>
            <button
              type="button"
              onClick={() => setAntiBounceNotice(null)}
              className="p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === "antibounce" ? (
          <div className="space-y-5">
            {/* Testador Anti-Bounce em Tempo Real */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <SearchCheck className="w-4 h-4 text-[#2563EB]" />
                  Testar E-mail (Validador Anti-Bounce em 4 Camadas)
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Valida sintaxe, erros de digitação, domínios temporários, Lista de Supressão e registro DNS MX real antes de enviar.
                </p>
              </div>
              <form onSubmit={handleValidateTest} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Digite um e-mail para testar (ex: teste@gmial.com ou cliente@empresa.com.br)"
                  className="flex-1 px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={testingEmail}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
                >
                  {testingEmail ? "Verificando MX..." : "Validar Agora"}
                </button>
              </form>
              {testResult && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-medium border ${
                    testResult.valid
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300"
                  }`}
                >
                  {testResult.valid
                    ? `✅ Válido para envio (${testResult.email}) — DNS MX verificado e livre de supressão.`
                    : `⛔ Bloqueado (${testResult.code}): ${testResult.reason}`}
                </div>
              )}
            </div>

            {/* Lista de Supressão (Hard Bounces + Bloqueios Manuais) */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Lista de Supressão Automática (Hard Bounces)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Endereços bloqueados automaticamente após erro permanente 550/551/553/554 ou adicionados manualmente.
                  </p>
                </div>
                <form onSubmit={handleAddSuppression} className="flex items-center gap-2">
                  <input
                    type="email"
                    required
                    value={manualBlockEmail}
                    onChange={(e) => setManualBlockEmail(e.target.value)}
                    placeholder="Bloquear e-mail manualmente..."
                    className="px-3 py-1.5 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                  >
                    Bloquear
                  </button>
                </form>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      <th className="py-3 px-4">E-mail</th>
                      <th className="py-3 px-4">Motivo</th>
                      <th className="py-3 px-4">Origem / Detalhe</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {suppressions.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-10 text-center text-slate-400 dark:text-zinc-500">
                          Nenhum endereço na Lista de Supressão. Tudo limpo!
                        </td>
                      </tr>
                    ) : (
                      suppressions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-mono font-medium text-slate-800 dark:text-zinc-200">
                            {s.email}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-500 border border-red-500/30">
                              {s.reason}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-zinc-400 max-w-sm truncate">
                            {s.errorMsg || s.source}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemoveSuppression(s.id)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              Liberar
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
        <>
        {/* Aviso de Boas Práticas de IP Warm-up */}
        <div className="rounded-2xl border border-blue-500/20 bg-blue-500/[0.06] px-4 py-3 flex items-start gap-3">
          <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
            <strong>Proteção de Reputação Ativa:</strong> todas as campanhas saem em lotes controlados pelo worker automático a cada 60 segundos com cabeçalho <code className="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10">List-Unsubscribe</code>. Para listas grandes (5.000–10.000), comece em <strong>10–30 e-mails/min</strong> para aquecer o IP com segurança.
          </p>
        </div>

        {/* Cards KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Campanhas Ativas
            </p>
            <p className="text-2xl font-bold text-blue-500 mt-1">{stats.active}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              E-mails Enviados
            </p>
            <p className="text-2xl font-bold text-emerald-500 mt-1">{stats.totalSent}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Pendentes na Fila
            </p>
            <p className="text-2xl font-bold text-amber-500 mt-1">{stats.totalPending}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Falhas
            </p>
            <p className="text-2xl font-bold text-red-500 mt-1">{stats.totalFailed}</p>
          </div>
        </div>

        {/* Lista de Campanhas */}
        <div className="space-y-3">
          {campaigns.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-12 text-center space-y-2">
              <Megaphone className="w-8 h-8 text-slate-300 dark:text-zinc-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-zinc-300">
                Nenhuma campanha criada ainda
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-500">
                Clique em <strong>+ Nova Campanha</strong> para importar um CSV ou colar uma lista de 1.000, 5.000 ou 10.000 destinatários com envio cadenciado.
              </p>
            </div>
          ) : (
            campaigns.map((c) => {
              const processed = c.sentCount + c.failedCount;
              const pct = c.totalCount > 0 ? Math.min(100, Math.round((processed / c.totalCount) * 100)) : 0;
              const pending = Math.max(0, c.totalCount - processed);
              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-5 space-y-4"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {c.name}
                        </h3>
                        {statusPill(c.status)}
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400">
                          {c.ratePerMin} / min
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        De: <strong className="text-slate-700 dark:text-zinc-300">{c.fromEmail}</strong> • Assunto: {c.subject}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {c.status === "RUNNING" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => handleCampaignAction(c.id, "tick")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-300 cursor-pointer disabled:opacity-50"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            Disparar Lote Agora
                          </button>
                          <button
                            type="button"
                            disabled={busyId === c.id}
                            onClick={() => handleCampaignAction(c.id, "pause")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-300 cursor-pointer disabled:opacity-50"
                          >
                            <Pause className="w-3.5 h-3.5" />
                            Pausar
                          </button>
                        </>
                      )}
                      {c.status === "PAUSED" && (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleCampaignAction(c.id, "resume")}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Retomar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Excluir campanha"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Barra de progresso */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-zinc-400">
                        <strong className="text-emerald-500">{c.sentCount}</strong> enviados •{" "}
                        <strong className="text-amber-500">{pending}</strong> pendentes •{" "}
                        <strong className="text-red-500">{c.failedCount}</strong> falhas (total{" "}
                        {c.totalCount})
                      </span>
                      <span className="font-mono font-bold text-slate-800 dark:text-white">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        </>
        )}
      </div>

      {/* Modal Nova Campanha */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreateCampaign}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111114] border border-slate-200 dark:border-[#232327] shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between sticky top-0 bg-white dark:bg-[#111114] z-10">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Nova Campanha de Disparo Cadenciado
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Suporta 1.000 / 5.000 / 10.000 destinatários com remoção automática de duplicados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 dark:text-red-300 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Nome da Campanha
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Aviso de Portões — Show Sábado"
                    className="w-full px-3.5 py-2 rounded-xl text-sm border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                    Remetente (Caixa Cadastrada)
                  </label>
                  <select
                    value={fromEmail}
                    onChange={(e) => setFromEmail(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-sm border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white outline-none focus:border-[#2563EB] cursor-pointer"
                  >
                    {mailboxes.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.email}
                      </option>
                    ))}
                    {!mailboxes.some((m) => m.email === "admin@gestaocomercial360.com.br") && (
                      <option value="admin@gestaocomercial360.com.br">
                        admin@gestaocomercial360.com.br
                      </option>
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                  Assunto (pode usar <code className="text-blue-500">{"{{nome}}"}</code>)
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: {{nome}}, seus portões abrem às 20h!"
                  className="w-full px-3.5 py-2 rounded-xl text-sm border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* Cadência de envio */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block">
                  Velocidade de Disparo (Proteção de IP)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {RATE_PRESETS.map((p) => {
                    const active = ratePerMin === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setRatePerMin(p.value)}
                        className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                          active
                            ? "border-[#2563EB] bg-blue-500/15 text-blue-600 dark:text-blue-300"
                            : "border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.03] text-slate-600 dark:text-zinc-400"
                        }`}
                      >
                        <p className="text-xs font-bold">{p.label}</p>
                        <p className="text-[10px] opacity-80 mt-0.5">{p.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Destinatários */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Lista de Destinatários ({parsedEmailCount} e-mails únicos válidos
                    {parsedEmailCount > 0 ? ` • ~${estimatedMinutes} min` : ""})
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Importar CSV / TXT
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
                <textarea
                  rows={4}
                  required
                  value={recipientsText}
                  onChange={(e) => setRecipientsText(e.target.value)}
                  placeholder={"joao@gmail.com, João Silva\nmaria@hotmail.com, Maria\ncliente@empresa.com.br"}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* Conteúdo HTML */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                  Corpo do E-mail (HTML — suporta <code className="text-blue-500">{"{{nome}}"}</code>)
                </label>
                <textarea
                  rows={5}
                  required
                  value={htmlBody}
                  onChange={(e) => setHtmlBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                  URL de Descadastro (Opcional — cabeçalho List-Unsubscribe)
                </label>
                <input
                  type="url"
                  value={unsubscribeUrl}
                  onChange={(e) => setUnsubscribeUrl(e.target.value)}
                  placeholder="https://seudominio.com.br/descadastrar"
                  className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={startNow}
                  onChange={(e) => setStartNow(e.target.checked)}
                  className="rounded border-slate-300 text-[#2563EB]"
                />
                Iniciar disparo cadenciado imediatamente após criar
              </label>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 dark:border-white/[0.08] flex items-center justify-end gap-2 sticky bottom-0 bg-white dark:bg-[#111114]">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || parsedEmailCount === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {saving
                  ? "Criando..."
                  : startNow
                  ? `Criar e Disparar (${parsedEmailCount})`
                  : `Salvar Pausada (${parsedEmailCount})`}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir Campanha"
        description="Esta ação remove a campanha e o histórico de destinatários vinculados a ela no banco de dados."
        targetLabel={deleteTarget?.name}
        confirmText="Sim, excluir campanha"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
