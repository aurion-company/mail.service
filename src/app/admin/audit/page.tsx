"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AppShell } from "@/components/AppShell";
import {
  ClipboardList,
  Search,
  RefreshCw,
  Download,
  Code2,
  X,
  Globe,
  Mail,
  KeyRound,
  ShieldCheck,
  Server,
  Clock,
} from "lucide-react";

interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  entity: string;
  target: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}

const ENTITY_FILTERS = [
  { key: "all", label: "Todos" },
  { key: "domain", label: "Domínios" },
  { key: "mailbox", label: "Caixas" },
  { key: "apikey", label: "API Keys" },
  { key: "system", label: "Sistema" },
  { key: "auth", label: "Autenticação" },
];

const ACTION_META: Record<string, { label: string; color: string }> = {
  DOMAIN_CREATED: {
    label: "Domínio Criado",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  DOMAIN_BRANDING_UPDATED: {
    label: "Logo/Marca Atualizada",
    color: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
  DOMAIN_DELETED: {
    label: "Domínio Removido",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  CLOUDFLARE_DNS_SYNC: {
    label: "DNS Cloudflare Sincronizado",
    color: "bg-sky-500/15 text-sky-500 border-sky-500/30",
  },
  MAILBOX_CREATED: {
    label: "Caixa Criada",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  MAILBOX_UPDATED: {
    label: "Caixa Editada",
    color: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
  MAILBOX_PASSWORD_RESET: {
    label: "Senha Redefinida",
    color: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  },
  MAILBOX_DELETED: {
    label: "Caixa Removida",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  APIKEY_CREATED: {
    label: "API Key Criada",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  APIKEY_REVOKED: {
    label: "API Key Revogada",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  STALWART_SYNC: {
    label: "Sincronização Stalwart",
    color: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  },
  DATABASE_CLEANUP: {
    label: "Limpeza de Dados",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  USER_LOGIN: {
    label: "Login no Sistema",
    color: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  },
  PASSWORD_CHANGED: {
    label: "Troca de Senha",
    color: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  },
  LABEL_CREATED: {
    label: "Pasta/Etiqueta Criada",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  LABEL_DELETED: {
    label: "Pasta/Etiqueta Removida",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  SSO_TOKEN_ISSUED: {
    label: "Token SSO Emitido",
    color: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  },
  EMAIL_RETRY: {
    label: "Reenvio Manual de E-mail",
    color: "bg-sky-500/15 text-sky-500 border-sky-500/30",
  },
  CAMPAIGN_CREATED: {
    label: "Campanha Criada",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  CAMPAIGN_STATUS_UPDATED: {
    label: "Status da Campanha Alterado",
    color: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
  CAMPAIGN_DELETED: {
    label: "Campanha Excluída",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  SUPPRESSION_ADDED: {
    label: "Bloqueado (Supressão)",
    color: "bg-red-500/15 text-red-500 border-red-500/30",
  },
  SUPPRESSION_REMOVED: {
    label: "Liberado da Supressão",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  WEBMAIL_PREFS_UPDATED: {
    label: "Preferências do Webmail",
    color: "bg-blue-500/15 text-blue-500 border-blue-500/30",
  },
  TEMPLATE_CREATED: {
    label: "Template Criado",
    color: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  },
  FILTER_CREATED: {
    label: "Filtro/Regra Criada",
    color: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30",
  },
  LEAD_HYGIENE_RUN: {
    label: "Higienização de Leads CSV",
    color: "bg-orange-500/15 text-orange-500 border-orange-500/30",
  },
};

function getEntityBadge(entity: string) {
  switch (entity) {
    case "domain":
      return { label: "Domínio", icon: Globe };
    case "mailbox":
      return { label: "Caixa", icon: Mail };
    case "apikey":
      return { label: "API Key", icon: KeyRound };
    case "auth":
      return { label: "Autenticação", icon: ShieldCheck };
    default:
      return { label: "Sistema", icon: Server };
  }
}

function formatDateTime(iso: string) {
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entity, setEntity] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditEntry | null>(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (entity !== "all") params.set("entity", entity);
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } finally {
      setLoading(false);
    }
  }, [entity, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLogs();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchLogs]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), total: logs.length, logs }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `aurionmail-auditoria-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const countByEntity = (e: string) => logs.filter((l) => l.entity === e).length;

  return (
    <AppShell>
      <div className="max-w-7xl w-full mx-auto px-6 py-7 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-500">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Logs de Auditoria
                </h1>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Histórico completo de alterações em domínios, caixas, senhas, API keys, DNS Cloudflare e acessos.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLogs}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/[0.08] text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar JSON
            </button>
          </div>
        </div>

        {/* Cards de resumo */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Eventos Registrados
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{logs.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Domínios & DNS
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {countByEntity("domain")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Caixas & Senhas
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {countByEntity("mailbox")}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Acessos & Sistema
            </p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {countByEntity("auth") + countByEntity("system") + countByEntity("apikey")}
            </p>
          </div>
        </div>

        {/* Filtros + Busca */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ENTITY_FILTERS.map((f) => {
              const active = entity === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setEntity(f.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "bg-white dark:bg-white/[0.04] border border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por ator, ação ou alvo..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        {/* Tabela de Auditoria */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-white/[0.02] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/[0.07] text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Usuário</th>
                  <th className="py-3 px-4">Ação</th>
                  <th className="py-3 px-4">Módulo</th>
                  <th className="py-3 px-4">Alvo</th>
                  <th className="py-3 px-4 text-right">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05] text-xs">
                {loading && logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                      Carregando registros de auditoria...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                      Nenhuma alteração registrada ainda para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const meta = ACTION_META[log.action] || {
                      label: log.action,
                      color: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
                    };
                    const ent = getEntityBadge(log.entity);
                    const EntityIcon = ent.icon;
                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 dark:text-zinc-400 font-mono text-[11px]">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3 h-3 opacity-60" />
                            {formatDateTime(log.createdAt)}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800 dark:text-zinc-200">
                          {log.actor}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${meta.color}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1.5">
                            <EntityIcon className="w-3.5 h-3.5 opacity-70" />
                            {ent.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-zinc-300 max-w-[240px] truncate">
                          {log.target || "—"}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedLog(log)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5 text-blue-500" />
                            Ver JSON
                          </button>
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

      {/* Modal de Detalhes JSON */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-white dark:bg-[#141418] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Detalhes do Evento de Auditoria
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-mono mt-0.5">
                  {selectedLog.action} • {formatDateTime(selectedLog.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5">
              <pre className="p-4 rounded-xl bg-slate-950 text-emerald-300 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
                {JSON.stringify(selectedLog, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
