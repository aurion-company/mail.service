"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  Flame,
  Upload,
  Download,
  Building2,
  ShieldAlert,
  Sparkles,
  Search,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Send,
  FileSpreadsheet,
  Clock,
  RefreshCw,
  FolderOpen,
  Trash2,
} from "lucide-react";

interface HygieneJob {
  id: string;
  name: string;
  fileName: string | null;
  totalImported: number;
  duplicatesCount: number;
  hotCount: number;
  corporateCount: number;
  warmCount: number;
  blockedCount: number;
  createdBy: string;
  createdAt: string;
}

interface QualifiedLeadItem {
  email: string;
  tier: "HOT" | "WARM" | "BLOCKED";
  segment: "CORPORATE" | "PERSONAL" | "GENERIC" | "INVALID";
  score: number;
  code: string;
  reason: string;
  suggestion?: string;
  row: Record<string, string>;
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes(";")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function AdminLeadsHygienePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [jobName, setJobName] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resultado da última análise
  const [currentJob, setCurrentJob] = useState<HygieneJob | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [items, setItems] = useState<QualifiedLeadItem[]>([]);
  const [filterTier, setFilterTier] = useState<"ALL" | "HOT" | "CORPORATE" | "WARM" | "BLOCKED">("ALL");
  const [search, setSearch] = useState("");

  // Diagnóstico Estratégico com IA (Failover Groq -> Gemini)
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReport, setAiReport] = useState<{
    resumoExecutivo: string;
    cadenciaRecomendada: string;
    estrategiaAbordagem: string[];
    assuntoSugerido: string;
    copyHtmlSugerida: string;
  } | null>(null);
  const [aiMeta, setAiMeta] = useState<{ provider: string; model: string; latencyMs: number } | null>(null);

  // Histórico salvo no PostgreSQL
  const [history, setHistory] = useState<HygieneJob[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [openingJobId, setOpeningJobId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HygieneJob | null>(null);
  const [deletingJob, setDeletingJob] = useState(false);
  const reportSectionRef = useRef<HTMLDivElement>(null);

  const handleOpenHistoryJob = async (jobId: string) => {
    setOpeningJobId(jobId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/leads/hygiene?id=${encodeURIComponent(jobId)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível abrir esta análise.");
        return;
      }
      if (!data.items || data.items.length === 0) {
        setError(
          "Esta análise foi criada antes da gravação completa dos resultados. Processe o CSV novamente para salvar os dados para download futuro."
        );
        return;
      }
      setCurrentJob(data.job);
      setHeaders(data.headers || ["email"]);
      setItems(data.items || []);
      setAiReport(data.aiReport || null);
      setAiMeta(null);
      setFilterTier("ALL");
      setSearch("");
      setTimeout(() => {
        reportSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } finally {
      setOpeningJobId(null);
    }
  };

  const confirmDeleteJob = async () => {
    if (!deleteTarget) return;
    setDeletingJob(true);
    try {
      await fetch(`/api/admin/leads/hygiene?id=${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      setHistory((prev) => prev.filter((h) => h.id !== deleteTarget.id));
      if (currentJob?.id === deleteTarget.id) {
        setCurrentJob(null);
        setItems([]);
      }
      setDeleteTarget(null);
    } finally {
      setDeletingJob(false);
    }
  };

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/admin/leads/hygiene");
      if (res.ok) {
        const data = await res.json();
        setHistory(data.jobs || []);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!jobName.trim()) {
      setJobName(file.name.replace(/\.(csv|txt)$/i, ""));
    }
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ""));
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) {
      setError("Suba um arquivo CSV/TXT ou cole sua lista de leads abaixo.");
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/leads/hygiene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: jobName.trim() || fileName || "Lista de Leads",
          fileName,
          csvText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível processar a lista.");
        return;
      }
      setCurrentJob(data.job);
      setHeaders(data.headers || ["email"]);
      setItems(data.items || []);
      setFilterTier("ALL");
      setSearch("");
      setAiReport(null);
      setAiMeta(null);
      loadHistory();
    } finally {
      setProcessing(false);
    }
  };

  const handleGenerateAiReport = async () => {
    if (!currentJob || items.length === 0) return;
    setAiLoading(true);
    try {
      const domainCounts = new Map<string, number>();
      for (const it of items) {
        if (it.tier === "HOT") {
          const dom = it.email.split("@")[1];
          if (dom) domainCounts.set(dom, (domainCounts.get(dom) || 0) + 1);
        }
      }
      const topDomains = Array.from(domainCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([d, c]) => `${d} (${c})`);

      const sampleLeads = items
        .filter((i) => i.tier === "HOT")
        .slice(0, 10)
        .map((i) => ({ email: i.email, segment: i.segment, ...i.row }));

      const res = await fetch("/api/admin/leads/ai-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: currentJob.id,
          listName: currentJob.name,
          totalImported: currentJob.totalImported,
          duplicatesCount: currentJob.duplicatesCount,
          hotCount: currentJob.hotCount,
          corporateCount: currentJob.corporateCount,
          warmCount: currentJob.warmCount,
          blockedCount: currentJob.blockedCount,
          topDomains,
          sampleLeads,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiReport(data.report || null);
        setAiMeta(data.aiMeta || null);
      }
    } finally {
      setAiLoading(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTier === "HOT" && item.tier !== "HOT") return false;
      if (filterTier === "CORPORATE" && item.segment !== "CORPORATE") return false;
      if (filterTier === "WARM" && item.tier !== "WARM") return false;
      if (filterTier === "BLOCKED" && item.tier !== "BLOCKED") return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.email.toLowerCase().includes(q) ||
          item.reason.toLowerCase().includes(q) ||
          Object.values(item.row).some((v) => v.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [items, filterTier, search]);

  const exportCsv = (mode: "hot" | "valid" | "full") => {
    const selected =
      mode === "hot"
        ? items.filter((i) => i.tier === "HOT")
        : mode === "valid"
        ? items.filter((i) => i.tier === "HOT" || i.tier === "WARM")
        : items;

    if (selected.length === 0) return;

    const baseCols = headers.length > 0 ? headers : ["email"];
    const extraCols =
      mode === "full"
        ? ["classificacao", "segmento", "score", "motivo", "sugestao_correcao"]
        : ["classificacao", "segmento", "score"];

    const allCols = [...baseCols, ...extraCols];
    const csvLines = [allCols.map(escapeCsvCell).join(",")];

    for (const item of selected) {
      const baseVals = baseCols.map((col) => item.row[col] ?? (col === "email" ? item.email : ""));
      const extraVals =
        mode === "full"
          ? [item.tier, item.segment, String(item.score), item.reason, item.suggestion || ""]
          : [item.tier, item.segment, String(item.score)];
      csvLines.push([...baseVals, ...extraVals].map(escapeCsvCell).join(","));
    }

    // UTF-8 BOM para abrir acentos perfeitamente no Excel em Português
    const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (currentJob?.name || "leads")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const suffix = mode === "hot" ? "leads-quentes" : mode === "valid" ? "todos-validos" : "relatorio-completo";
    a.href = url;
    a.download = `${slug || "aurion"}-${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToCampaign = (useAiCopy = false) => {
    const hot = items.filter((i) => i.tier === "HOT");
    if (hot.length === 0) return;
    const nameKey = headers.find((h) => /nome|name/i.test(h));
    const lines = hot.map((i) => {
      const n = nameKey ? i.row[nameKey] : "";
      return n ? `${i.email}, ${n}` : i.email;
    });
    sessionStorage.setItem(
      "aurionmail_prefill_campaign",
      JSON.stringify({
        name: `Campanha — ${currentJob?.name || "Leads Quentes"}`,
        recipientsText: lines.join("\n"),
        ...(useAiCopy && aiReport
          ? {
              subject: aiReport.assuntoSugerido,
              htmlBody: aiReport.copyHtmlSugerida,
            }
          : {}),
      })
    );
    router.push("/admin/campaigns?prefill=hot");
  };

  const hotPct =
    items.length > 0 ? Math.round((items.filter((i) => i.tier === "HOT").length / items.length) * 100) : 0;
  const warmPct =
    items.length > 0 ? Math.round((items.filter((i) => i.tier === "WARM").length / items.length) * 100) : 0;
  const blockedPct = items.length > 0 ? Math.max(0, 100 - hotPct - warmPct) : 0;

  return (
    <AppShell>
      <div className="max-w-7xl w-full mx-auto px-6 py-7 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500/20 to-rose-500/20 border border-orange-500/30 flex items-center justify-center text-orange-500">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Filtro de Leads Quentes & Higienização CSV
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Importe um CSV, valide DNS MX + Anti-Bounce em lote, separe Leads Quentes e exporte um novo CSV limpo.
              </p>
            </div>
          </div>
        </div>

        {/* Formulário de Upload / Cola CSV */}
        <form
          onSubmit={handleAnalyze}
          className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] p-5 space-y-4"
        >
          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
            <div className="md:col-span-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                Nome do Relatório / Lista
              </label>
              <input
                type="text"
                value={jobName}
                onChange={(e) => setJobName(e.target.value)}
                placeholder="Ex: Base Evento Sábado — Compradores VIP"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-dashed border-[#2563EB]/60 bg-blue-500/[0.06] hover:bg-blue-500/[0.12] text-[#2563EB] dark:text-blue-400 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {fileName ? `Arquivo: ${fileName}` : "Importar Arquivo .CSV / .TXT"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
              Conteúdo CSV (ou cole sua lista — mantém todas as colunas originais como Nome, Telefone, Empresa)
            </label>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"nome,email,telefone,empresa\nJoão Silva,joao@empresa.com.br,11999999999,Empresa X\nMaria,maria@gmial.com,11988888888,\nContato,contato@empresa.com.br,11977777777,Empresa Y"}
              className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Verifica: <strong>Sintaxe</strong> • <strong>Typos (@gmial)</strong> • <strong>Descartáveis</strong> •{" "}
              <strong>Lista de Supressão</strong> • <strong>DNS MX real</strong> • <strong>Corporativo vs Genérico</strong>
            </p>
            <button
              type="submit"
              disabled={processing || !csvText.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Sparkles className={`w-4 h-4 ${processing ? "animate-spin" : ""}`} />
              {processing ? "Validando DNS MX & Classificando..." : "Analisar e Filtrar Leads Quentes"}
            </button>
          </div>
        </form>

        {/* Relatório do Resultado */}
        {currentJob && items.length > 0 && (
          <div ref={reportSectionRef} className="space-y-5">
            {/* Cards KPI do Relatório */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Importados</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{currentJob.totalImported}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{items.length} únicos analisados</p>
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" /> Leads Quentes
                </p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {currentJob.hotCount} <span className="text-sm font-semibold">({hotPct}%)</span>
                </p>
                <p className="text-[11px] text-emerald-600/80 dark:text-emerald-300/80 mt-0.5">
                  {currentJob.corporateCount} corporativos
                </p>
              </div>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Mornos / Genéricos
                </p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {currentJob.warmCount} <span className="text-sm font-semibold">({warmPct}%)</span>
                </p>
                <p className="text-[11px] text-amber-600/80 dark:text-amber-300/80 mt-0.5">
                  contato@, sac@, info@
                </p>
              </div>
              <div className="rounded-2xl border border-red-500/30 bg-red-500/[0.06] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-red-600 dark:text-red-400">
                  Inválidos / Bloqueados
                </p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                  {currentJob.blockedCount} <span className="text-sm font-semibold">({blockedPct}%)</span>
                </p>
                <p className="text-[11px] text-red-600/80 dark:text-red-300/80 mt-0.5">
                  Sem MX, typo ou bounce
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Copy className="w-3.5 h-3.5" /> Duplicados
                </p>
                <p className="text-2xl font-bold text-slate-700 dark:text-zinc-200 mt-1">
                  {currentJob.duplicatesCount}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">Removidos da lista</p>
              </div>
            </div>

            {/* Barra de distribuição + Ações de Exportação CSV */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-700 dark:text-zinc-200">
                    Saúde da Lista — {currentJob.name}
                  </span>
                  <span className="text-emerald-500">{hotPct}% prontos para disparo</span>
                </div>
                <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-white/10">
                  <div className="bg-emerald-500 h-full transition-all" style={{ width: `${hotPct}%` }} />
                  <div className="bg-amber-400 h-full transition-all" style={{ width: `${warmPct}%` }} />
                  <div className="bg-red-500 h-full transition-all" style={{ width: `${blockedPct}%` }} />
                </div>
              </div>

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportCsv("hot")}
                    disabled={currentJob.hotCount === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV Quentes ({currentJob.hotCount.toLocaleString("pt-BR")})
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCsv("valid")}
                    disabled={currentJob.hotCount + currentJob.warmCount === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-slate-700 dark:text-zinc-200 whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-blue-500" />
                    CSV Válidos ({(currentJob.hotCount + currentJob.warmCount).toLocaleString("pt-BR")})
                  </button>
                  <button
                    type="button"
                    onClick={() => exportCsv("full")}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-slate-700 dark:text-zinc-200 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-400" />
                    Relatório Completo
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateAiReport}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${aiLoading ? "animate-spin" : ""}`} />
                    {aiLoading ? "Analisando..." : "Diagnóstico & Copy IA"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendToCampaign(false)}
                    disabled={currentJob.hotCount === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm whitespace-nowrap cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Criar Campanha
                  </button>
                </div>
              </div>
            </div>

            {/* Card de Diagnóstico Estratégico com IA (Groq -> Gemini Failover) */}
            {aiReport && (
              <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/[0.07] via-indigo-500/[0.04] to-transparent p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-500" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Diagnóstico Estratégico & Copy Sugerida pela IA
                    </h3>
                  </div>
                  {aiMeta && (
                    <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-300 border border-violet-500/30">
                      Motor online: {aiMeta.model} ({aiMeta.latencyMs}ms)
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-700 dark:text-zinc-200 leading-relaxed">
                  {aiReport.resumoExecutivo}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                      Plano de Ação Recomendado
                    </p>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-zinc-300 list-disc pl-4">
                      {(aiReport.estrategiaAbordagem || []).map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
                      <strong>Cadência ideal:</strong> {aiReport.cadenciaRecomendada}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/80 dark:bg-white/[0.03] border border-slate-200 dark:border-white/[0.08] space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                      Campanha Pronta Sugerida
                    </p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Assunto: <span className="font-normal">{aiReport.assuntoSugerido}</span>
                    </p>
                    <div
                      className="p-2.5 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 text-xs max-h-32 overflow-y-auto"
                      dangerouslySetInnerHTML={{ __html: aiReport.copyHtmlSugerida }}
                    />
                    <button
                      type="button"
                      onClick={() => handleSendToCampaign(true)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Usar Copy da IA + Leads Quentes na Campanha
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tabela Filtrável de Leads */}
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-white/[0.08] flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: `Todos (${items.length})` },
                      { id: "HOT", label: `🔥 Quentes (${currentJob.hotCount})` },
                      { id: "CORPORATE", label: `🏢 Corporativos (${currentJob.corporateCount})` },
                      { id: "WARM", label: `🟡 Mornos (${currentJob.warmCount})` },
                      { id: "BLOCKED", label: `❌ Bloqueados (${currentJob.blockedCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterTier(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        filterTier === f.id
                          ? "bg-[#2563EB] text-white"
                          : "bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full md:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar e-mail ou motivo..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-[#141418] z-10">
                    <tr className="border-b border-slate-200 dark:border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="py-3 px-4">E-mail</th>
                      <th className="py-3 px-4">Classificação</th>
                      <th className="py-3 px-4">Segmento</th>
                      <th className="py-3 px-4">Score</th>
                      <th className="py-3 px-4">Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {filteredItems.slice(0, 300).map((item, idx) => (
                      <tr key={`${item.email}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-800 dark:text-zinc-200">
                          {item.email}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {item.tier === "HOT" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" /> Quente
                            </span>
                          ) : item.tier === "WARM" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                              Morno
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-500 border border-red-500/30">
                              <ShieldAlert className="w-3 h-3" /> Bloqueado
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-slate-600 dark:text-zinc-400">
                          {item.segment === "CORPORATE" ? (
                            <span className="inline-flex items-center gap-1 text-blue-500 font-semibold">
                              <Building2 className="w-3.5 h-3.5" /> Corporativo
                            </span>
                          ) : item.segment === "PERSONAL" ? (
                            "Pessoal"
                          ) : item.segment === "GENERIC" ? (
                            "Genérico"
                          ) : (
                            "Inválido"
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-700 dark:text-zinc-300">
                          {item.score}/100
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 dark:text-zinc-400">
                          {item.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredItems.length > 300 && (
                <div className="px-4 py-2.5 border-t border-slate-200 dark:border-white/[0.06] text-[11px] text-slate-500 text-center">
                  Exibindo os primeiros 300 de {filteredItems.length} registros. O arquivo CSV exporta 100% da lista.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Histórico de Relatórios Salvos no PostgreSQL */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Histórico de Higienizações Salvas
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Relatórios de listas já processadas no AurionMail.
              </p>
            </div>
            <button
              type="button"
              onClick={loadHistory}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`} />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Lista / Arquivo</th>
                  <th className="py-3 px-4">Importados</th>
                  <th className="py-3 px-4">🔥 Quentes</th>
                  <th className="py-3 px-4">🟡 Mornos</th>
                  <th className="py-3 px-4">❌ Bloqueados</th>
                  <th className="py-3 px-4">Aproveitamento</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Nenhuma lista analisada ainda. Suba seu primeiro CSV acima!
                    </td>
                  </tr>
                ) : (
                  history.map((h) => {
                    const uniqueTotal = Math.max(1, h.totalImported - h.duplicatesCount);
                    const pct = Math.round((h.hotCount / uniqueTotal) * 100);
                    const isOpened = currentJob?.id === h.id;
                    return (
                      <tr
                        key={h.id}
                        onClick={() => handleOpenHistoryJob(h.id)}
                        className={`cursor-pointer transition-colors ${
                          isOpened
                            ? "bg-blue-500/10"
                            : "hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 opacity-60" />
                            {new Date(h.createdAt).toLocaleString("pt-BR")}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-800 dark:text-zinc-200">
                          {h.name}
                          {h.fileName && (
                            <span className="block text-[10px] font-normal text-slate-400">
                              {h.fileName}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">{h.totalImported}</td>
                        <td className="py-3 px-4 font-bold text-emerald-500">
                          {h.hotCount} <span className="text-[10px] font-normal opacity-80">({h.corporateCount} corp)</span>
                        </td>
                        <td className="py-3 px-4 text-amber-500 font-semibold">{h.warmCount}</td>
                        <td className="py-3 px-4 text-red-500 font-semibold">{h.blockedCount}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-zinc-200">
                          {pct}%
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div
                            className="inline-flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              disabled={openingJobId === h.id}
                              onClick={() => handleOpenHistoryJob(h.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#EFF6FF] dark:bg-blue-500/15 hover:bg-[#DBEAFE] dark:hover:bg-blue-500/25 text-[#1D4ED8] dark:text-blue-300 cursor-pointer disabled:opacity-50"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                              {openingJobId === h.id ? "Abrindo..." : "Abrir / Baixar"}
                            </button>
                            <button
                              type="button"
                              title="Excluir do histórico"
                              onClick={() => setDeleteTarget(h)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir Análise do Histórico"
        description="Esta ação remove o relatório e os resultados filtrados salvos desta higienização no banco de dados."
        targetLabel={deleteTarget?.name}
        confirmText="Sim, excluir análise"
        loading={deletingJob}
        onConfirm={confirmDeleteJob}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
