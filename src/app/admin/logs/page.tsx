"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  Key,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Eye,
  X,
  Trash2,
  Send,
  Copy,
  Check,
  Terminal,
  RefreshCw,
} from "lucide-react";

interface ApiKeyItem {
  id: string;
  name: string;
  systemSlug: string;
  keyPrefix: string;
  rawKeyPreview: string;
  rateLimitPerMin: number;
  active: boolean;
  sentToday: number;
}

interface LogItem {
  id: string;
  messageId: string;
  systemName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  htmlBody: string;
  status: "QUEUED" | "SENT" | "DELIVERED" | "BOUNCED" | "FAILED";
  attempts: number;
  errorMsg: string | null;
  tags: Record<string, string>;
  metadata: Record<string, unknown>;
  createdAt: string;
}

interface DomainOpt {
  id: string;
  name: string;
}

interface MailboxOpt {
  id: string;
  email: string;
  displayName: string;
}

export default function LogsPage() {
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [domains, setDomains] = useState<DomainOpt[]>([]);
  const [mailboxes, setMailboxes] = useState<MailboxOpt[]>([]);
  const [retryNotice, setRetryNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [metrics, setMetrics] = useState({
    sentToday: 0,
    deliveryRate: 100,
    queued: 0,
    failed: 0,
  });
  const [filterSystem, setFilterSystem] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [previewLog, setPreviewLog] = useState<LogItem | null>(null);
  const [previewTab, setPreviewTab] = useState<"html" | "json">("html");

  // Modal Nova API Key detalhado
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keySlug, setKeySlug] = useState("");
  const [keyEnv, setKeyEnv] = useState<"live" | "test">("live");
  const [keyDomain, setKeyDomain] = useState("");
  const [keyRate, setKeyRate] = useState("120");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Modal Simulador de Disparo Real
  const [simModalOpen, setSimModalOpen] = useState(false);
  const [simFrom, setSimFrom] = useState("admin@gestaocomercial360.com.br");
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [simTo, setSimTo] = useState("");
  const [simSubject, setSimSubject] = useState("Teste de Disparo Transacional — AurionMail");
  const [simHtml, setSimHtml] = useState(
    `<div style="font-family:Inter,sans-serif;padding:24px;border:1px solid #e2e8f0;border-radius:12px;"><h2 style="color:#8C0052;margin:0 0 8px;">Disparo AurionMail OK!</h2><p style="color:#334155;">Este e-mail foi disparado diretamente pela API Transacional do <strong>AurionMail</strong> via Stalwart SMTP 465.</p></div>`
  );
  const [simSending, setSimSending] = useState(false);
  const [simResult, setSimResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadAll = async () => {
    const [kRes, lRes, dRes, mRes] = await Promise.all([
      fetch("/api/admin/apikeys"),
      fetch(`/api/v1/logs?system=${filterSystem}&status=${filterStatus}`),
      fetch("/api/admin/domains"),
      fetch("/api/admin/mailboxes"),
    ]);
    const kData = await kRes.json();
    const lData = await lRes.json();
    const dData = await dRes.json();
    const mData = await mRes.json();
    setApiKeys(kData.apiKeys || []);
    setLogs(lData.logs || []);
    setDomains(dData.domains || []);
    const mbxList: MailboxOpt[] = mData.mailboxes || [];
    setMailboxes(mbxList);
    if (mbxList.length > 0 && !mbxList.some((m) => m.email === simFrom)) {
      const preferred =
        mbxList.find((m) => m.email.startsWith("admin@")) || mbxList[0];
      setSimFrom(preferred.email);
    }
    if (lData.metrics) setMetrics(lData.metrics);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSystem, filterStatus]);

  const handleNameChange = (val: string) => {
    setKeyName(val);
    const auto = val
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 12);
    setKeySlug(auto);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/apikeys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: keyName,
        systemSlug: `${keyEnv === "test" ? "test_" : ""}${keySlug || "app"}`,
        rateLimitPerMin: Number(keyRate) || 120,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setApiKeys((prev) => [data.apiKey, ...prev]);
      setCreatedSecret(data.secretKeyOnce);
      setKeyName("");
      setKeySlug("");
    }
  };

  const [revokeTarget, setRevokeTarget] = useState<ApiKeyItem | null>(null);
  const [revoking, setRevoking] = useState(false);

  const handleDeleteKey = (id: string) => {
    const found = apiKeys.find((k) => k.id === id) || null;
    setRevokeTarget(found);
  };

  const confirmRevokeKey = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await fetch(`/api/admin/apikeys?id=${revokeTarget.id}`, { method: "DELETE" });
      setApiKeys((prev) => prev.filter((k) => k.id !== revokeTarget.id));
      setRevokeTarget(null);
    } finally {
      setRevoking(false);
    }
  };

  const handleRetryLog = async (id: string) => {
    setRetryingId(id);
    setRetryNotice(null);
    try {
      const res = await fetch("/api/v1/logs/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (res.ok && data.sent) {
        setRetryNotice({ ok: true, text: "E-mail reenviado com sucesso pelo Stalwart SMTP!" });
      } else {
        setRetryNotice({
          ok: false,
          text: `Falha ao reenviar: ${data.error || "verifique as credenciais SMTP"}`,
        });
      }
      await loadAll();
    } finally {
      setRetryingId(null);
    }
  };

  const handleSendSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simTo.trim()) return;
    setSimSending(true);
    setSimResult(null);
    try {
      const res = await fetch("/api/v1/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          internalWebmail: true,
          from: simFrom.trim(),
          to: simTo.trim(),
          subject: simSubject.trim(),
          html: simHtml,
          text: simHtml.replace(/<[^>]+>/g, ""),
          tags: { source: "admin_simulator" },
        }),
      });
      const data = await res.json();
      if (res.ok && data.sentViaStalwart) {
        setSimResult({
          ok: true,
          message: `E-mail enviado com sucesso via Stalwart SMTP! ID: ${data.messageId}`,
        });
      } else if (res.ok && data.queuedInBullMQ) {
        setSimResult({
          ok: true,
          message: `Adicionado à fila BullMQ/Redis! ID: ${data.id}`,
        });
      } else {
        setSimResult({
          ok: false,
          message: data.error || "Falha ao enviar via SMTP. Verifique o status no ADM Central.",
        });
      }
      await loadAll();
    } catch {
      setSimResult({ ok: false, message: "Erro de rede ao disparar teste." });
    } finally {
      setSimSending(false);
    }
  };

  const statusBadge = (status: LogItem["status"]) => {
    if (status === "DELIVERED" || status === "SENT") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D]">
          <CheckCircle2 className="w-3.5 h-3.5" />
          {status === "DELIVERED" ? "Entregue" : "Enviado"}
        </span>
      );
    }
    if (status === "QUEUED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#B45309]">
          <Clock className="w-3.5 h-3.5" />
          Na Fila
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C]">
        <AlertTriangle className="w-3.5 h-3.5" />
        {status === "BOUNCED" ? "Bounce" : "Falhou"}
      </span>
    );
  };

  return (
    <AppShell>
      <div className="max-w-6xl w-full mx-auto px-6 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A] dark:text-white tracking-tight">
              Disparos Automáticos & API Keys
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Monitor transacional estilo Resend/Mailgun com fila BullMQ e chaves isoladas por sistema.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setSimResult(null);
                setSimModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#2563EB]" />
              Testar Disparo API
            </button>
            <button
              onClick={() => {
                setCreatedSecret(null);
                setCopiedSecret(false);
                setKeyModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nova API Key
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-[#64748B]">Enviados</p>
            <p className="text-2xl font-bold text-[#0F172A] dark:text-white mt-1">
              {metrics.sentToday}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-[#64748B]">Taxa de Entrega</p>
            <p className="text-2xl font-bold text-[#15803D] mt-1">{metrics.deliveryRate}%</p>
          </div>
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-[#64748B]">Na Fila (BullMQ)</p>
            <p className="text-2xl font-bold text-[#B45309] mt-1">{metrics.queued}</p>
          </div>
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4">
            <p className="text-xs font-medium text-[#64748B]">Falhas / Bounces</p>
            <p className="text-2xl font-bold text-[#B91C1C] mt-1">{metrics.failed}</p>
          </div>
        </div>

        {/* Sistemas Conectados (API Keys) */}
        <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
              <Key className="w-4 h-4 text-[#2563EB]" />
              Sistemas Conectados (API Keys)
            </h2>
          </div>
          {apiKeys.length === 0 ? (
            <p className="text-xs text-[#64748B] py-4 text-center">
              Nenhuma API Key criada ainda. Clique em <strong>+ Nova API Key</strong> para integrar um sistema externo (MOOVA, Gestão 360, etc.).
            </p>
          ) : (
            <div className="grid md:grid-cols-3 gap-3">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/60 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#0F172A] dark:text-white">{k.name}</p>
                      <code className="text-[11px] text-[#64748B]">{k.rawKeyPreview}</code>
                    </div>
                    <button
                      onClick={() => handleDeleteKey(k.id)}
                      className="p-1 rounded text-[#64748B] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
                    <span>Limite: {k.rateLimitPerMin}/min</span>
                    <span className="font-semibold text-[#1D4ED8] dark:text-blue-400">
                      {k.sentToday} disparos
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tabela de Logs */}
        <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
              Logs de Disparos em Tempo Real
            </h2>
            <div className="flex items-center gap-2">
              <select
                value={filterSystem}
                onChange={(e) => setFilterSystem(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="all">Todos os Sistemas</option>
                {apiKeys.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                <option value="all">Todos os Status</option>
                <option value="DELIVERED">Entregue</option>
                <option value="SENT">Enviado</option>
                <option value="QUEUED">Na Fila</option>
                <option value="BOUNCED">Bounce</option>
                <option value="FAILED">Falhou</option>
              </select>
            </div>
          </div>

          {retryNotice && (
            <div
              className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between ${
                retryNotice.ok
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30"
              }`}
            >
              <span>{retryNotice.text}</span>
              <button
                type="button"
                onClick={() => setRetryNotice(null)}
                className="p-0.5 hover:opacity-70 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="px-4 py-3">Sistema</th>
                  <th className="px-4 py-3">Destinatário</th>
                  <th className="px-4 py-3">Assunto</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Tentativas</th>
                  <th className="px-4 py-3 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-xs">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#64748B]">
                      Nenhum disparo registrado ainda. Clique em <strong>Testar Disparo API</strong> acima para enviar seu primeiro teste!
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-[#0F172A] dark:text-white">
                        {log.systemName}
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-slate-300">
                        {log.toEmail}
                      </td>
                      <td className="px-4 py-3 text-[#0F172A] dark:text-slate-200 max-w-xs truncate">
                        {log.subject}
                      </td>
                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          {statusBadge(log.status)}
                          {log.errorMsg && (
                            <p
                              title={log.errorMsg}
                              className="text-[11px] text-red-600 dark:text-red-400 max-w-[240px] truncate"
                            >
                              {log.errorMsg}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#64748B]">{log.attempts}x</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(log.status === "QUEUED" || log.status === "FAILED") && (
                            <button
                              type="button"
                              disabled={retryingId === log.id}
                              onClick={() => handleRetryLog(log.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EFF6FF] dark:bg-blue-950/60 hover:bg-[#DBEAFE] text-[#1D4ED8] dark:text-blue-300 font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw className={`w-3 h-3 ${retryingId === log.id ? "animate-spin" : ""}`} />
                              {retryingId === log.id ? "Enviando..." : "Reenviar Agora"}
                            </button>
                          )}
                          <button
                            onClick={() => {
                              setPreviewLog(log);
                              setPreviewTab("html");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-[#334155] dark:text-slate-200 font-medium cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Ver HTML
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
      </div>

      {/* Modal Simulador de Disparo Real */}
      {simModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSendSimulation}
            className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Testar Disparo Transacional (SMTP Real)
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Envia um e-mail real via Stalwart e grava o log imediatamente na tabela.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {simResult && (
              <div
                className={`p-3 rounded-xl text-xs font-medium ${
                  simResult.ok
                    ? "bg-[#DCFCE7] text-[#15803D]"
                    : "bg-[#FEE2E2] text-[#B91C1C]"
                }`}
              >
                {simResult.message}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Remetente (De)
                </label>
                {mailboxes.length > 0 ? (
                  <select
                    value={simFrom}
                    onChange={(e) => setSimFrom(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB] cursor-pointer"
                  >
                    {mailboxes.map((m) => (
                      <option key={m.id} value={m.email}>
                        {m.email} {m.displayName ? `(${m.displayName})` : ""}
                      </option>
                    ))}
                    {!mailboxes.some((m) => m.email === "admin@gestaocomercial360.com.br") && (
                      <option value="admin@gestaocomercial360.com.br">
                        admin@gestaocomercial360.com.br (SMTP padrão)
                      </option>
                    )}
                  </select>
                ) : (
                  <input
                    type="email"
                    required
                    value={simFrom}
                    onChange={(e) => setSimFrom(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                  />
                )}
              </div>
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Destinatário (Para)
                </label>
                <input
                  type="email"
                  required
                  value={simTo}
                  onChange={(e) => setSimTo(e.target.value)}
                  placeholder="seuemail@gmail.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Assunto
                </label>
                <input
                  type="text"
                  required
                  value={simSubject}
                  onChange={(e) => setSimSubject(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                  Conteúdo HTML
                </label>
                <textarea
                  rows={4}
                  value={simHtml}
                  onChange={(e) => setSimHtml(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSimModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={simSending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {simSending ? "Disparando..." : "Disparar Teste Agora"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Preview HTML / JSON */}
      {previewLog && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  {previewLog.subject}
                </h3>
                <p className="text-xs text-[#64748B]">
                  De: {previewLog.fromEmail} → Para: {previewLog.toEmail}
                </p>
              </div>
              <button
                onClick={() => setPreviewLog(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#E2E8F0] dark:border-slate-800">
              <button
                onClick={() => setPreviewTab("html")}
                className={`pb-2.5 px-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  previewTab === "html"
                    ? "border-[#2563EB] text-[#2563EB]"
                    : "border-transparent text-[#64748B]"
                }`}
              >
                Preview HTML
              </button>
              <button
                onClick={() => setPreviewTab("json")}
                className={`pb-2.5 px-2 text-xs font-semibold border-b-2 cursor-pointer ${
                  previewTab === "json"
                    ? "border-[#2563EB] text-[#2563EB]"
                    : "border-transparent text-[#64748B]"
                }`}
              >
                Payload JSON
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 bg-[#F8FAFC] dark:bg-slate-900/50">
              {previewLog.errorMsg && (
                <div className="mb-4 p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">
                  Erro SMTP: {previewLog.errorMsg}
                </div>
              )}
              {previewTab === "html" ? (
                <div
                  className="bg-white text-[#0F172A] p-5 rounded-xl border border-[#E2E8F0]"
                  dangerouslySetInnerHTML={{ __html: previewLog.htmlBody }}
                />
              ) : (
                <pre className="text-xs font-mono bg-slate-900 text-slate-100 p-4 rounded-xl overflow-x-auto">
                  {JSON.stringify(previewLog, null, 2)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Nova API Key Detalhado */}
      {keyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
                  Gerar Nova API Key
                </h3>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Crie uma credencial isolada para conectar um sistema externo ao AurionMail.
                </p>
              </div>
              <button
                onClick={() => setKeyModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdSecret ? (
              <div className="space-y-4">
                <p className="text-xs text-[#15803D] bg-[#DCFCE7] p-3 rounded-xl font-medium">
                  Chave gerada com sucesso! Copie agora — por segurança ela não será exibida novamente.
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-slate-100 dark:bg-slate-900 p-2.5 rounded-lg break-all">
                    {createdSecret}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(createdSecret);
                      setCopiedSecret(true);
                    }}
                    className="p-2.5 rounded-lg bg-[#2563EB] text-white cursor-pointer"
                  >
                    {copiedSecret ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#64748B] flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" />
                    Exemplo pronto para usar no seu sistema (cURL):
                  </p>
                  <pre className="text-[11px] font-mono bg-slate-950 text-slate-200 p-3 rounded-xl overflow-x-auto">
{`curl -X POST https://mail.gestaocomercial360.com.br/api/v1/send \\
  -H "Authorization: Bearer ${createdSecret}" \\
  -H "Content-Type: application/json" \\
  -d '{"from":"noreply@${keyDomain || "gestaocomercial360.com.br"}","to":"cliente@email.com","subject":"Olá","html":"<h1>Teste</h1>"}'`}
                  </pre>
                </div>

                <div className="flex justify-end">
                  <button
                    onClick={() => setKeyModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateKey} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                    Nome do Sistema / Projeto
                  </label>
                  <input
                    type="text"
                    required
                    value={keyName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="ex: MOOVA Tickets Produção"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                      Ambiente
                    </label>
                    <select
                      value={keyEnv}
                      onChange={(e) => setKeyEnv(e.target.value as "live" | "test")}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                    >
                      <option value="live">Produção (sk_live_)</option>
                      <option value="test">Homologação (sk_test_)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                      Identificador (Prefixo)
                    </label>
                    <input
                      type="text"
                      required
                      value={keySlug}
                      onChange={(e) => setKeySlug(e.target.value)}
                      placeholder="ex: moova"
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#64748B]">
                  Preview da chave:{" "}
                  <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#2563EB]">
                    sk_{keyEnv}_{keySlug || "sistema"}_••••••••
                  </code>
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                      Domínio Principal (opcional)
                    </label>
                    <select
                      value={keyDomain}
                      onChange={(e) => setKeyDomain(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none"
                    >
                      <option value="">Todos os domínios</option>
                      {domains.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#334155] dark:text-slate-300 block mb-1">
                      Limite de Envios / Minuto
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={keyRate}
                      onChange={(e) => setKeyRate(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  O limite por minuto protege a reputação do IP da VPS 1 contra picos repentinos de envio.
                </p>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setKeyModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
                  >
                    Gerar Chave
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revogar API Key"
        description="Sistemas integrados que estiverem utilizando esta chave perderão imediatamente o acesso para disparar e-mails pela API."
        targetLabel={revokeTarget ? `${revokeTarget.name} (${revokeTarget.keyPrefix}...)` : undefined}
        confirmText="Sim, revogar chave"
        loading={revoking}
        onConfirm={confirmRevokeKey}
        onCancel={() => setRevokeTarget(null)}
      />
    </AppShell>
  );
}
