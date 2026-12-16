"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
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

export default function LogsPage() {
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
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

  // Modal Nova API Key
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keySlug, setKeySlug] = useState("");
  const [keyRate, setKeyRate] = useState("120");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loadAll = async () => {
    const [kRes, lRes] = await Promise.all([
      fetch("/api/admin/apikeys"),
      fetch(`/api/v1/logs?system=${filterSystem}&status=${filterStatus}`),
    ]);
    const kData = await kRes.json();
    const lData = await lRes.json();
    setApiKeys(kData.apiKeys || []);
    setLogs(lData.logs || []);
    if (lData.metrics) setMetrics(lData.metrics);
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSystem, filterStatus]);

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/apikeys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: keyName,
        systemSlug: keySlug,
        rateLimitPerMin: Number(keyRate),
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

  const handleDeleteKey = async (id: string) => {
    if (!confirm("Revogar esta API Key?")) return;
    await fetch(`/api/admin/apikeys?id=${id}`, { method: "DELETE" });
    setApiKeys((prev) => prev.filter((k) => k.id !== id));
  };

  const handleTestDispatch = async () => {
    const firstKey = apiKeys[0];
    if (!firstKey) return;
    await fetch("/api/v1/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${firstKey.rawKeyPreview}`,
      },
      body: JSON.stringify({
        from: "noreply@moovatickets.com.br",
        to: "teste.cliente@gmail.com",
        subject: `[Teste API] Disparo via ${firstKey.name}`,
        html: `<h2>Disparo Transacional OK</h2><p>Enviado via API REST do Central Mail Hub às ${new Date().toLocaleTimeString("pt-BR")}.</p>`,
        tags: { env: "test" },
      }),
    });
    loadAll();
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
              onClick={handleTestDispatch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#2563EB]" />
              Simular Disparo API
            </button>
            <button
              onClick={() => {
                setCreatedSecret(null);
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
            <p className="text-xs font-medium text-[#64748B]">Enviados Hoje</p>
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
                    {k.sentToday} hoje
                  </span>
                </div>
              </div>
            ))}
          </div>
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
                {logs.map((log) => (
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
                    <td className="px-4 py-3">{statusBadge(log.status)}</td>
                    <td className="px-4 py-3 text-[#64748B]">{log.attempts}x</td>
                    <td className="px-4 py-3 text-right">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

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

      {/* Modal Nova API Key */}
      {keyModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              Gerar Nova API Key
            </h3>

            {createdSecret ? (
              <div className="space-y-4">
                <p className="text-xs text-[#15803D] bg-[#DCFCE7] p-3 rounded-xl font-medium">
                  Chave gerada com sucesso! Copie agora — ela não será exibida novamente.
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
              <form onSubmit={handleCreateKey} className="space-y-3">
                <input
                  type="text"
                  required
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="Nome do sistema (ex: MOOVA Tickets Prod)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  required
                  value={keySlug}
                  onChange={(e) => setKeySlug(e.target.value)}
                  placeholder="Slug do prefixo (ex: moova)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
                <input
                  type="number"
                  value={keyRate}
                  onChange={(e) => setKeyRate(e.target.value)}
                  placeholder="Limite de envios por minuto"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#2563EB]"
                />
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
    </AppShell>
  );
}
