"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import {
  Inbox,
  Send,
  Clock,
  Server,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Globe,
  Mail,
  Key,
  HardDrive,
  AlertCircle,
  Trash2,
  X,
  Copy,
  Check,
  Lock,
} from "lucide-react";

interface HealthCheckItem {
  id: string;
  name: string;
  ok: boolean;
  latencyMs: number;
  detail: string;
}

interface TelemetryData {
  range: string;
  updatedAt: string;
  kpis: {
    receivedMessages: number;
    sentMessages: number;
    pendingMessages: number;
    serverMemoryMb: number;
    serverTotalMemoryMb: number;
    appMemoryMb: number;
    uptimeHours: number;
  };
  counts: {
    domains: number;
    activeDomains: number;
    mailboxes: number;
    apiKeys: number;
  };
  cleanMailPct: number;
  rejections: { label: string; count: number; color: string }[];
  series: { label: string; sent: number; received: number }[];
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  const w = 110;
  const h = 28;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(values.length - 1, 1)) * w;
      const y = h - (v / max) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-7 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<TelemetryData | null>(null);
  const [range, setRange] = useState<"24h" | "7d" | "30d">("24h");
  const [activeTab, setActiveTab] = useState<"overview" | "delivery" | "security" | "storage">(
    "overview"
  );
  const [loading, setLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [healthChecks, setHealthChecks] = useState<HealthCheckItem[]>([]);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Modal seguro de Zerar Dados (seleção + confirmação de texto + senha ADM)
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetTargets, setResetTargets] = useState<string[]>([]);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [copiedPhrase, setCopiedPhrase] = useState(false);
  const [resetting, setResetting] = useState(false);

  const CONFIRM_PHRASE = "ZERAR AURIONMAIL";

  const toggleResetTarget = (key: string) => {
    setResetTargets((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const loadHealth = async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch("/api/admin/health");
      if (res.ok) {
        const json = await res.json();
        setHealthChecks(json.checks || []);
      }
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleResetData = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);

    if (resetTargets.length === 0) {
      setResetError("Marque pelo menos um item que deseja apagar.");
      return;
    }
    if (resetConfirmText.trim() !== CONFIRM_PHRASE) {
      setResetError(`Cole exatamente "${CONFIRM_PHRASE}" no campo de confirmação.`);
      return;
    }
    if (!resetPassword) {
      setResetError("Digite a senha do painel ADM para confirmar.");
      return;
    }

    setResetting(true);
    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targets: resetTargets,
          confirmText: resetConfirmText.trim(),
          password: resetPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setResetError(json.error || "Não foi possível concluir a exclusão.");
        return;
      }
      setResetSuccess(json.message);
      setResetTargets([]);
      setResetConfirmText("");
      setResetPassword("");
      await Promise.all([loadTelemetry(range), loadHealth()]);
    } finally {
      setResetting(false);
    }
  };

  const loadTelemetry = async (selectedRange = range) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/telemetry?range=${selectedRange}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTelemetry(range);
    loadHealth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  const series = data?.series || [];
  const maxPoint = Math.max(
    ...series.map((s) => s.received + s.sent),
    5
  );

  // Construção do gráfico SVG de área empilhada (Received + Sent)
  const chartW = 640;
  const chartH = 220;
  const padL = 32;
  const padR = 12;
  const padT = 14;
  const padB = 26;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const xPos = (i: number) =>
    padL + (i / Math.max(series.length - 1, 1)) * innerW;
  const yPos = (val: number) =>
    padT + innerH - (val / maxPoint) * innerH;

  const receivedArea =
    series.length > 0
      ? [
          `M ${xPos(0)} ${yPos(0)}`,
          ...series.map((s, i) => `L ${xPos(i)} ${yPos(s.received)}`),
          `L ${xPos(series.length - 1)} ${yPos(0)}`,
          "Z",
        ].join(" ")
      : "";

  const totalArea =
    series.length > 0
      ? [
          `M ${xPos(0)} ${yPos(series[0].received)}`,
          ...series.map((s, i) => `L ${xPos(i)} ${yPos(s.received + s.sent)}`),
          ...[...series]
            .reverse()
            .map((s, revI) => {
              const i = series.length - 1 - revI;
              return `L ${xPos(i)} ${yPos(s.received)}`;
            }),
          "Z",
        ].join(" ")
      : "";

  const receivedLine = series
    .map((s, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(s.received)}`)
    .join(" ");

  const totalLine = series
    .map((s, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(s.received + s.sent)}`)
    .join(" ");

  const maxRejection = Math.max(
    ...(data?.rejections.map((r) => r.count) || [1]),
    1
  );

  return (
    <AppShell>
      <div className="max-w-7xl w-full mx-auto px-6 py-6 space-y-6">
        {/* Top bar estilo Stalwart Observability */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 p-1 rounded-full shadow-2xs">
            {[
              { id: "overview", label: "Overview" },
              { id: "delivery", label: "Entrega (Delivery)" },
              { id: "security", label: "Segurança" },
              { id: "storage", label: "Storage R2" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() =>
                  setActiveTab(tab.id as "overview" | "delivery" | "security" | "storage")
                }
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]"
                    : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 text-xs font-medium text-[#475569] dark:text-slate-300">
              <Server className="w-3.5 h-3.5 text-[#2563EB]" />
              VPS 1 · 46.224.103.31
            </span>

            <select
              value={range}
              onChange={(e) => setRange(e.target.value as "24h" | "7d" | "30d")}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 text-xs font-semibold text-[#0F172A] dark:text-slate-200 outline-none cursor-pointer"
            >
              <option value="24h">Últimas 24 horas</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
            </select>

            <button
              onClick={() => loadTelemetry(range)}
              title="Atualizar telemetria"
              className="p-2 rounded-xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 text-[#475569] hover:text-[#2563EB] cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* 4 KPI Cards com Sparklines (Received, Sent, Pending, Server Memory) */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <span className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-[#E11D48]">
                <Inbox className="w-3.5 h-3.5" />
              </span>
              Mensagens Recebidas
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                  {data?.kpis.receivedMessages ?? 0}
                </p>
                <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#15803D]">
                  ↗ Ativo
                </span>
              </div>
              <Sparkline
                values={series.map((s) => s.received)}
                color="#E11D48"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <span className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-[#14B8A6]">
                <Send className="w-3.5 h-3.5" />
              </span>
              Mensagens Enviadas
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                  {data?.kpis.sentMessages ?? 0}
                </p>
                <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#15803D]">
                  SMTP 465
                </span>
              </div>
              <Sparkline
                values={series.map((s) => s.sent)}
                color="#14B8A6"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <span className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600">
                <Clock className="w-3.5 h-3.5" />
              </span>
              Mensagens Pendentes
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                  {data?.kpis.pendingMessages ?? 0}
                </p>
                <span className="text-[11px] text-[#64748B]">
                  Fila BullMQ / Redis
                </span>
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-amber-50/70 to-white dark:from-amber-950/30 dark:to-[#111827] border border-amber-200/70 dark:border-amber-900/40 rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <span className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400">
                <Server className="w-3.5 h-3.5" />
              </span>
              Memória do Servidor
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-[#0F172A] dark:text-white tracking-tight">
                  {data ? `${data.kpis.serverMemoryMb} MB` : "—"}
                </p>
                <span className="text-[11px] text-[#64748B]">
                  App: {data?.kpis.appMemoryMb ?? 0} MB · Total:{" "}
                  {data ? `${Math.round(data.kpis.serverTotalMemoryMb / 1024)} GB` : "—"}
                </span>
              </div>
              <Sparkline values={[42, 44, 43, 45, 44, 46, 45]} color="#F43F5E" />
            </div>
          </div>
        </div>

        {/* Conteúdo dinâmico por Aba */}
        {activeTab === "overview" && (
          <>
            {/* Grid Principal: Gráfico de Mensagens (esquerda) + Clean Mail & Rejections (direita) */}
            <div className="grid lg:grid-cols-3 gap-5">
              {/* Gráfico de Área Empilhada */}
              <div className="lg:col-span-2 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A] dark:text-white">
                      Mensagens — Tráfego no Período
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Volume de mensagens recebidas e enviadas (PostgreSQL + Stalwart)
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-medium">
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
                      recebidas
                    </span>
                    <span className="flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#14B8A6]" />
                      enviadas
                    </span>
                  </div>
                </div>

                <div className="relative w-full">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                    {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
                      const y = padT + innerH * (1 - pct);
                      const val = Math.round(maxPoint * pct);
                      return (
                        <g key={pct}>
                          <line
                            x1={padL}
                            x2={chartW - padR}
                            y1={y}
                            y2={y}
                            stroke="currentColor"
                            className="text-slate-200 dark:text-slate-800"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={padL - 6}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-400 text-[9px]"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {receivedArea && (
                      <path d={receivedArea} fill="#E11D48" fillOpacity="0.28" />
                    )}
                    {totalArea && (
                      <path d={totalArea} fill="#14B8A6" fillOpacity="0.32" />
                    )}
                    {receivedLine && (
                      <path
                        d={receivedLine}
                        fill="none"
                        stroke="#E11D48"
                        strokeWidth="2"
                      />
                    )}
                    {totalLine && (
                      <path
                        d={totalLine}
                        fill="none"
                        stroke="#14B8A6"
                        strokeWidth="2"
                      />
                    )}

                    {series.map((s, i) => (
                      <g key={i}>
                        {i % 3 === 0 && (
                          <text
                            x={xPos(i)}
                            y={chartH - 6}
                            textAnchor="middle"
                            className="fill-slate-400 text-[9px]"
                          >
                            {s.label}
                          </text>
                        )}
                        <rect
                          x={xPos(i) - innerW / Math.max(series.length * 2, 1)}
                          y={padT}
                          width={innerW / Math.max(series.length, 1)}
                          height={innerH}
                          fill="transparent"
                          onMouseEnter={() => setHoverIdx(i)}
                          onMouseLeave={() => setHoverIdx(null)}
                        />
                        {hoverIdx === i && (
                          <circle
                            cx={xPos(i)}
                            cy={yPos(s.received + s.sent)}
                            r="4"
                            fill="#14B8A6"
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                        )}
                      </g>
                    ))}
                  </svg>

                  {hoverIdx !== null && series[hoverIdx] && (
                    <div className="pointer-events-none absolute top-1 right-3 flex items-center gap-3 px-3 py-1.5 rounded-lg bg-slate-900/90 dark:bg-slate-800/95 text-white border border-white/10 shadow-lg text-xs backdrop-blur-xs">
                      <span className="font-semibold text-slate-200">
                        {series[hoverIdx].label}
                      </span>
                      <span className="text-[#FB7185] font-medium">
                        Recebidas: {series[hoverIdx].received}
                      </span>
                      <span className="text-[#2DD4BF] font-medium">
                        Enviadas: {series[hoverIdx].sent}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Coluna Direita: Clean Mail + Rejections */}
              <div className="space-y-5">
                <div className="bg-gradient-to-br from-rose-50/80 to-white dark:from-[#2B101A] dark:to-[#111827] border border-rose-200/70 dark:border-rose-900/40 rounded-2xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#8C0052] dark:text-rose-300">
                    <ShieldCheck className="w-4 h-4" />
                    Clean mail
                  </div>
                  <p className="text-4xl font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                    {data ? `${data.cleanMailPct}%` : "100%"}
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Proporção de mensagens legítimas entregues sem bounce ou spam no período.
                  </p>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A] dark:text-white">
                      <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
                      Rejeições & Segurança
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[#64748B]">
                      {range}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {(data?.rejections || []).map((item) => {
                      const widthPct =
                        item.count > 0
                          ? Math.max(8, Math.round((item.count / maxRejection) * 100))
                          : 0;
                      return (
                        <div key={item.label} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <span className="col-span-5 text-[#475569] dark:text-slate-300 truncate">
                            {item.label}
                          </span>
                          <div className="col-span-5 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${widthPct}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="col-span-2 text-right font-semibold text-[#0F172A] dark:text-white">
                            {item.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === "delivery" && (
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Entrega & Fila Transacional (SMTP 465 + BullMQ)
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Resumo de entregas, latência do motor SMTP e acesso direto aos logs completos.
                </p>
              </div>
              <Link
                href="/admin/logs"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold"
              >
                Abrir Monitor de Disparos
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Servidor SMTP de Saída</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                  46.224.103.31:465 (SSL/TLS)
                </p>
                <p className="text-[11px] text-[#15803D] mt-1">Mail-Tester: 9.5 / 10</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Taxa de Limpeza / Entrega</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                  {data?.cleanMailPct ?? 100}% entregues com sucesso
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {data?.kpis.pendingMessages ?? 0} pendentes na fila BullMQ
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Reverse DNS (PTR Hetzner)</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                  stalwart.gestaocomercial360.com.br
                </p>
                <p className="text-[11px] text-[#15803D] mt-1">Alinhado com SPF + DKIM + DMARC</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === "security" && (
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Segurança, Autenticação DNS & Proteção Anti-Spam
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Monitoramento de rejeições, proteção DMARC e assinaturas criptográficas DKIM.
                </p>
              </div>
              <Link
                href="/admin/domains"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold"
              >
                Auditar Domínios & DNS
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {(data?.rejections || []).map((item) => (
                <div
                  key={item.label}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-sm font-semibold text-[#0F172A] dark:text-white">
                      {item.label}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "storage" && (
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white">
                  Armazenamento de E-mails & Anexos (Cloudflare R2 S3)
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Todos os corpos e anexos pesados são armazenados no bucket S3 sem lotar o SSD da VPS 1.
                </p>
              </div>
              <Link
                href="/admin/mailboxes"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-xs font-semibold"
              >
                Gerenciar Cotas
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Bucket Cloudflare R2</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1 font-mono">
                  mail-aurionservice
                </p>
                <p className="text-[11px] text-[#15803D] mt-1">Região: auto · Egress grátis</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Índices & Metadados (VPS 1)</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                  RocksDB (/var/lib/stalwart)
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Memória em uso: {data?.kpis.serverMemoryMb ?? 0} MB
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-[#E2E8F0] dark:border-slate-800">
                <p className="text-xs text-[#64748B]">Caixas Provisionadas</p>
                <p className="text-sm font-bold text-[#0F172A] dark:text-white mt-1">
                  {data?.counts.mailboxes ?? 0} caixa(s) ativa(s)
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Cotas configuráveis por conta (1 GB a 50 GB)
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Atalhos Rápidos Multi-Tenant + Serviços da VPS 1 */}
        <div className="grid md:grid-cols-3 gap-4">
          <Link
            href="/admin/domains"
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between hover:border-[#2563EB] transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] dark:bg-blue-950/60 text-[#2563EB] flex items-center justify-center">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Domínios Multi-Tenant</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white">
                  {data?.counts.activeDomains ?? 0} / {data?.counts.domains ?? 0} ativos
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB]" />
          </Link>

          <Link
            href="/admin/mailboxes"
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between hover:border-[#2563EB] transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Caixas de Entrada</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white">
                  {data?.counts.mailboxes ?? 0} mailboxes
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB]" />
          </Link>

          <Link
            href="/admin/logs"
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4 flex items-center justify-between hover:border-[#2563EB] transition-colors group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-[#64748B]">Sistemas & API Keys</p>
                <p className="text-base font-bold text-[#0F172A] dark:text-white">
                  {data?.counts.apiKeys ?? 0} chaves ativas
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:text-[#2563EB]" />
          </Link>
        </div>

        {/* Diagnóstico de Conexões ao Vivo + Serviços da VPS 1 */}
        <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-2">
              <HardDrive className="w-3.5 h-3.5 text-[#2563EB]" />
              Conexões em Tempo Real (VPS 1)
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={loadHealth}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] ${checkingHealth ? "animate-spin" : ""}`} />
                Testar Conexões
              </button>
              <button
                onClick={() => {
                  setResetTargets([]);
                  setResetConfirmText("");
                  setResetPassword("");
                  setResetError(null);
                  setResetSuccess(null);
                  setCopiedPhrase(false);
                  setResetModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar Dados...
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-3">
            {healthChecks.map((chk) => (
              <div
                key={chk.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2 ${
                  chk.ok
                    ? "border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20"
                    : "border-red-200/80 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate">
                    {chk.name}
                  </span>
                  {chk.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-[#475569] dark:text-slate-300 break-words">
                  {chk.detail}
                </p>
                <span className="text-[10px] font-mono text-[#64748B]">
                  {chk.latencyMs}ms
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
            <a
              href={
                process.env.NEXT_PUBLIC_STALWART_URL ||
                "https://stalwart.gestaocomercial360.com.br"
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
            >
              Painel Stalwart
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={
                process.env.NEXT_PUBLIC_SNAPPYMAIL_URL ||
                "http://46.224.103.31:8888"
              }
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
            >
              SnappyMail (:8888)
              <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-[#64748B]">
              Bucket R2: <code className="font-mono">mail-aurionservice</code>
            </span>
          </div>
        </div>
      </div>

      {/* Modal Seguro de Limpeza de Dados (3 Etapas) */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleResetData}
            className="bg-white dark:bg-[#0F172A] border border-red-200 dark:border-red-900/50 rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
                    Limpeza Segura do Banco de Dados
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Ação irreversível no PostgreSQL. Marque exatamente o que deseja apagar.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">
                {resetError}
              </div>
            )}

            {resetSuccess && (
              <div className="p-3 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-medium">
                {resetSuccess}
              </div>
            )}

            {/* Passo 1: Seleção granular */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#334155] dark:text-slate-200">
                1. Selecione o que deseja apagar:
              </p>
              <div className="space-y-1.5">
                {[
                  { id: "logs", label: "Logs de Disparos", desc: "Histórico de e-mails enviados e falhas" },
                  { id: "apikeys", label: "API Keys", desc: "Chaves de integração dos sistemas externos" },
                  { id: "mailboxes", label: "Caixas de Entrada", desc: "Contas cadastradas no banco do painel" },
                  { id: "domains", label: "Domínios", desc: "Remove domínios e também caixas vinculadas" },
                  { id: "webhooks", label: "Webhooks", desc: "Endpoints de notificação cadastrados" },
                ].map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                      resetTargets.includes(opt.id)
                        ? "border-red-300 dark:border-red-800 bg-red-50/60 dark:bg-red-950/30"
                        : "border-[#E2E8F0] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={resetTargets.includes(opt.id)}
                      onChange={() => toggleResetTarget(opt.id)}
                      className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <div className="leading-tight">
                      <span className="text-xs font-semibold text-[#0F172A] dark:text-white block">
                        {opt.label}
                      </span>
                      <span className="text-[11px] text-[#64748B]">{opt.desc}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Passo 2: Copiar e colar frase de confirmação */}
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
              <p className="text-xs font-bold text-[#334155] dark:text-slate-200">
                2. Copie o texto abaixo e cole no campo para confirmar:
              </p>
              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700">
                <code className="text-xs font-bold tracking-wider text-red-600 dark:text-red-400 select-all">
                  {CONFIRM_PHRASE}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(CONFIRM_PHRASE);
                    setCopiedPhrase(true);
                    setTimeout(() => setCopiedPhrase(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569] dark:text-slate-300 hover:text-[#0F172A] cursor-pointer"
                >
                  {copiedPhrase ? (
                    <Check className="w-3.5 h-3.5 text-[#15803D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedPhrase ? "Copiado" : "Copiar"}
                </button>
              </div>
              <input
                type="text"
                value={resetConfirmText}
                onChange={(e) => setResetConfirmText(e.target.value)}
                placeholder={`Cole aqui: ${CONFIRM_PHRASE}`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono outline-none focus:border-red-500"
              />
            </div>

            {/* Passo 3: Senha do painel ADM */}
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
              <label className="text-xs font-bold text-[#334155] dark:text-slate-200 block">
                3. Confirme sua senha do Painel ADM Central:
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="Digite sua senha administrativa"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  resetting ||
                  resetTargets.length === 0 ||
                  resetConfirmText.trim() !== CONFIRM_PHRASE ||
                  !resetPassword
                }
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {resetting ? "Apagando..." : "Confirmar Exclusão Permanente"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
