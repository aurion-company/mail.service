"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Settings,
  Sliders,
  PenTool,
  Palmtree,
  Filter,
  FileCode2,
  Plus,
  Trash2,
  Check,
  Undo2,
  Sparkles,
  Forward,
  Ban,
  HardDrive,
} from "lucide-react";

export interface WebmailPrefs {
  mailboxEmail: string;
  density: "default" | "comfortable" | "compact";
  inboxType: "default" | "unread_first" | "starred_first";
  undoSendSeconds: number;
  hoverActions: boolean;
  defaultFont: string;
  signatureEnabled: boolean;
  signatureHtml: string;
  autoReplyEnabled: boolean;
  autoReplySubject: string;
  autoReplyBody: string;
  groupByConversation?: boolean;
  dateFormat?: string;
  timeFormat?: string;
  timezone?: string;
  forwardEnabled?: boolean;
  forwardTo?: string;
}

export interface EmailTemplateItem {
  id: string;
  name: string;
  subject: string;
  htmlBody: string;
}

interface MailFilterItem {
  id: string;
  name: string;
  matchFrom: string;
  matchSubject: string;
  actionArchive: boolean;
  actionMarkRead: boolean;
  actionStar: boolean;
  actionLabel: string | null;
  actionDelete: boolean;
  actionForwardTo: string | null;
  active: boolean;
}

interface WebmailSettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  mailboxEmail: string;
  prefs: WebmailPrefs;
  onPrefsChange: (next: WebmailPrefs) => void;
  labels: { id: string; name: string; color: string }[];
  templates: EmailTemplateItem[];
  onTemplatesReload: () => void;
  storageInfo?: {
    usedMb: number;
    quotaMb: number;
    messageCount: number;
    folderCounts: Record<string, number>;
  };
}

export function WebmailSettingsDrawer({
  open,
  onClose,
  mailboxEmail,
  prefs,
  onPrefsChange,
  labels,
  templates,
  onTemplatesReload,
  storageInfo,
}: WebmailSettingsDrawerProps) {
  const [fullModalOpen, setFullModalOpen] = useState(false);
  const [tab, setTab] = useState<
    "general" | "signature" | "autoreply" | "forwarding" | "filters" | "blocked" | "storage" | "templates"
  >("general");
  const [draft, setDraft] = useState<WebmailPrefs>(prefs);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  // Filtros
  const [filters, setFilters] = useState<MailFilterItem[]>([]);
  const [fName, setFName] = useState("");
  const [fFrom, setFFrom] = useState("");
  const [fSubject, setFSubject] = useState("");
  const [fArchive, setFArchive] = useState(false);
  const [fMarkRead, setFMarkRead] = useState(false);
  const [fStar, setFStar] = useState(false);
  const [fDelete, setFDelete] = useState(false);
  const [fLabel, setFLabel] = useState("");
  const [fForward, setFForward] = useState("");
  const [applyingFilters, setApplyingFilters] = useState(false);
  const [filterApplyMsg, setFilterApplyMsg] = useState<string | null>(null);

  // Novo Template
  const [tName, setTName] = useState("");
  const [tSubject, setTSubject] = useState("");
  const [tBody, setTBody] = useState("");

  useEffect(() => {
    setDraft(prefs);
  }, [prefs]);

  useEffect(() => {
    if (fullModalOpen && mailboxEmail) {
      fetch(`/api/v1/filters?mailbox=${encodeURIComponent(mailboxEmail)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.filters) setFilters(d.filters);
        })
        .catch(() => {});
    }
  }, [fullModalOpen, mailboxEmail]);

  const persistPrefs = async (next: WebmailPrefs) => {
    onPrefsChange(next);
    setDraft(next);
    setSaving(true);
    setSavedOk(false);
    try {
      await fetch("/api/v1/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...next, mailboxEmail }),
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || (!fFrom.trim() && !fSubject.trim())) return;
    const res = await fetch("/api/v1/filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mailboxEmail,
        name: fName.trim(),
        matchFrom: fFrom.trim(),
        matchSubject: fSubject.trim(),
        actionArchive: fArchive,
        actionMarkRead: fMarkRead,
        actionStar: fStar,
        actionDelete: fDelete,
        actionLabel: fLabel || null,
        actionForwardTo: fForward.trim() || null,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.filter) setFilters((prev) => [data.filter, ...prev]);
      setFName("");
      setFFrom("");
      setFSubject("");
      setFArchive(false);
      setFMarkRead(false);
      setFStar(false);
      setFDelete(false);
      setFLabel("");
      setFForward("");
    }
  };

  const handleDeleteFilter = async (id: string) => {
    await fetch(`/api/v1/filters?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setFilters((prev) => prev.filter((f) => f.id !== id));
  };

  const handleApplyFiltersNow = async () => {
    setApplyingFilters(true);
    setFilterApplyMsg(null);
    try {
      const res = await fetch("/api/v1/filters/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mailboxEmail }),
      });
      const data = await res.json();
      setFilterApplyMsg(data.message || "Regras aplicadas!");
    } finally {
      setApplyingFilters(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim() || !tBody.trim()) return;
    const res = await fetch("/api/v1/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mailboxEmail,
        name: tName.trim(),
        subject: tSubject.trim(),
        htmlBody: tBody.replace(/\n/g, "<br/>"),
      }),
    });
    if (res.ok) {
      setTName("");
      setTSubject("");
      setTBody("");
      onTemplatesReload();
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    await fetch(`/api/v1/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    onTemplatesReload();
  };

  if (!open && !fullModalOpen) return null;

  return (
    <>
      {/* Quick Settings Slide-over (Estilo Gmail) */}
      {open && !fullModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px] flex justify-end" onClick={onClose}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[330px] max-w-[92vw] h-full bg-white dark:bg-[#111114] border-l border-[#E2E8F0] dark:border-[#232327] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between">
              <span className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#2563EB]" />
                Configurações Rápidas
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-5 overflow-y-auto flex-1">
              <button
                type="button"
                onClick={() => setFullModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl border border-[#2563EB]/40 bg-[#EFF6FF] dark:bg-blue-500/15 hover:bg-[#DBEAFE] dark:hover:bg-blue-500/25 text-[#1D4ED8] dark:text-blue-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Ver todas as configurações
              </button>

              {/* Densidade */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-zinc-500">
                  Densidade da Lista
                </p>
                {(
                  [
                    { id: "default", label: "Padrão", desc: "Com prévia e espaçamento equilibrado" },
                    { id: "comfortable", label: "Confortável", desc: "Mais espaço para leitura" },
                    { id: "compact", label: "Compacta", desc: "Mais e-mails visíveis na tela" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => persistPrefs({ ...draft, density: opt.id })}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      draft.density === opt.id
                        ? "border-[#2563EB] bg-blue-500/10"
                        : "border-[#E2E8F0] dark:border-white/[0.08] hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-white">{opt.label}</p>
                      <p className="text-[11px] text-[#64748B] dark:text-zinc-400">{opt.desc}</p>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        draft.density === opt.id ? "border-[#2563EB] bg-[#2563EB]" : "border-slate-300 dark:border-zinc-600"
                      }`}
                    >
                      {draft.density === opt.id && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </button>
                ))}
              </div>

              {/* Tipo de Caixa de Entrada */}
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-zinc-500">
                  Tipo de Caixa de Entrada
                </p>
                {(
                  [
                    { id: "default", label: "Padrão (mais recentes)" },
                    { id: "unread_first", label: "Não lidos primeiro" },
                    { id: "starred_first", label: "Com estrela primeiro" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => persistPrefs({ ...draft, inboxType: opt.id })}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                      draft.inboxType === opt.id
                        ? "border-[#2563EB] bg-blue-500/10 text-[#1D4ED8] dark:text-blue-300"
                        : "border-[#E2E8F0] dark:border-white/[0.08] text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {draft.inboxType === opt.id && <Check className="w-3.5 h-3.5 text-[#2563EB]" />}
                  </button>
                ))}
              </div>

              {/* Atalho rápido Desfazer Envio */}
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-zinc-500 flex items-center gap-1.5">
                  <Undo2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  Desfazer Envio (Undo Send)
                </p>
                <div className="flex items-center gap-1.5">
                  {[0, 5, 10, 20, 30].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => persistPrefs({ ...draft, undoSendSeconds: sec })}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        draft.undoSendSeconds === sec
                          ? "bg-[#2563EB] text-white border-[#2563EB]"
                          : "border-[#E2E8F0] dark:border-white/10 text-slate-600 dark:text-zinc-400"
                      }`}
                    >
                      {sec === 0 ? "Off" : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Completo de Configurações do Webmail */}
      {fullModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setFullModalOpen(false);
            onClose();
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#111114] border border-[#E2E8F0] dark:border-[#232327] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  Configurações do Webmail — {mailboxEmail}
                </h2>
                <p className="text-xs text-[#64748B] dark:text-zinc-400">
                  Preferências salvas no banco de dados PostgreSQL para esta caixa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFullModalOpen(false);
                  onClose();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Abas */}
            <div className="px-6 pt-3 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center gap-2 overflow-x-auto">
              {(
                [
                  { id: "general", label: "Geral & Envio", icon: Sliders },
                  { id: "signature", label: "Assinatura", icon: PenTool },
                  { id: "autoreply", label: "Férias / Auto-Resposta", icon: Palmtree },
                  { id: "forwarding", label: "Encaminhamento", icon: Forward },
                  { id: "filters", label: "Filtros & Regras", icon: Filter },
                  { id: "blocked", label: "Bloqueados", icon: Ban },
                  { id: "storage", label: "Armazenamento", icon: HardDrive },
                  { id: "templates", label: "Templates", icon: FileCode2 },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "border-[#2563EB] text-[#2563EB]"
                        : "border-transparent text-[#64748B] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {tab === "general" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Período para Desfazer Envio (Undo Send)
                      </label>
                      <select
                        value={draft.undoSendSeconds}
                        onChange={(e) => setDraft({ ...draft, undoSendSeconds: Number(e.target.value) })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value={0}>Desativado (envia imediatamente)</option>
                        <option value={5}>5 segundos</option>
                        <option value={10}>10 segundos (Recomendado)</option>
                        <option value={20}>20 segundos</option>
                        <option value={30}>30 segundos</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Fonte Padrão do Compositor
                      </label>
                      <select
                        value={draft.defaultFont}
                        onChange={(e) => setDraft({ ...draft, defaultFont: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value="Inter">Inter (Sans-Serif Moderna)</option>
                        <option value="Arial">Arial (Clássica)</option>
                        <option value="Georgia">Georgia (Serifada)</option>
                        <option value="monospace">Monospace (Técnica)</option>
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.hoverActions}
                      onChange={(e) => setDraft({ ...draft, hoverActions: e.target.checked })}
                      className="rounded text-[#2563EB]"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Ativar ações rápidas ao passar o mouse (Hover Actions)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Exibe botões de arquivar, excluir e marcar como lido diretamente sobre cada mensagem da lista.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.groupByConversation)}
                      onChange={(e) => setDraft({ ...draft, groupByConversation: e.target.checked })}
                      className="rounded text-[#2563EB]"
                    />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Agrupar mensagens por conversa (Threads)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Agrupa respostas (Re:/Fwd:) do mesmo assunto em uma única linha na lista com contador.
                      </p>
                    </div>
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Formato de Data
                      </label>
                      <select
                        value={draft.dateFormat || "DD/MM/YYYY"}
                        onChange={(e) => setDraft({ ...draft, dateFormat: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value="DD/MM/YYYY">DD/MM/AAAA (Brasil)</option>
                        <option value="MM/DD/YYYY">MM/DD/AAAA (EUA)</option>
                        <option value="YYYY-MM-DD">AAAA-MM-DD (ISO)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Formato de Hora
                      </label>
                      <select
                        value={draft.timeFormat || "24h"}
                        onChange={(e) => setDraft({ ...draft, timeFormat: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value="24h">24 horas (01:01 – 23:59)</option>
                        <option value="12h">12 horas (AM / PM)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Fuso Horário
                      </label>
                      <select
                        value={draft.timezone || "America/Sao_Paulo"}
                        onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value="America/Sao_Paulo">(UTC-03:00) Brasília</option>
                        <option value="America/Manaus">(UTC-04:00) Manaus</option>
                        <option value="America/New_York">(UTC-05:00) Nova York</option>
                        <option value="UTC">(UTC+00:00) UTC</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    {savedOk && <span className="text-xs font-semibold text-emerald-500">Salvo com sucesso!</span>}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => persistPrefs(draft)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
                    >
                      {saving ? "Salvando..." : "Salvar Preferências"}
                    </button>
                  </div>
                </div>
              )}

              {tab === "signature" && (
                <div className="space-y-4">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.signatureEnabled}
                      onChange={(e) => setDraft({ ...draft, signatureEnabled: e.target.checked })}
                      className="rounded text-[#2563EB]"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Inserir assinatura automaticamente ao escrever novos e-mails
                    </span>
                  </label>
                  <textarea
                    rows={6}
                    value={draft.signatureHtml}
                    onChange={(e) => setDraft({ ...draft, signatureHtml: e.target.value })}
                    placeholder={`Atenciosamente,<br/><strong>Seu Nome</strong><br/>Aurion Company • gestaocomercial360.com.br`}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-mono border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                  />
                  {draft.signatureHtml && (
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]">
                      <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">Prévia da Assinatura:</p>
                      <div
                        className="text-xs text-slate-700 dark:text-zinc-200"
                        dangerouslySetInnerHTML={{ __html: draft.signatureHtml }}
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-3">
                    {savedOk && <span className="text-xs font-semibold text-emerald-500">Assinatura salva!</span>}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => persistPrefs(draft)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                    >
                      Salvar Assinatura
                    </button>
                  </div>
                </div>
              )}

              {tab === "autoreply" && (
                <div className="space-y-4">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.autoReplyEnabled}
                      onChange={(e) => setDraft({ ...draft, autoReplyEnabled: e.target.checked })}
                      className="rounded text-[#2563EB]"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Ativar Resposta Automática de Férias / Ausência
                    </span>
                  </label>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Assunto da Resposta Automática
                    </label>
                    <input
                      type="text"
                      value={draft.autoReplySubject}
                      onChange={(e) => setDraft({ ...draft, autoReplySubject: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Mensagem
                    </label>
                    <textarea
                      rows={5}
                      value={draft.autoReplyBody}
                      onChange={(e) => setDraft({ ...draft, autoReplyBody: e.target.value })}
                      placeholder="Olá! No momento estou ausente e retornarei seu e-mail em breve."
                      className="w-full px-3.5 py-2.5 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    {savedOk && <span className="text-xs font-semibold text-emerald-500">Salvo!</span>}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => persistPrefs(draft)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                    >
                      Salvar Auto-Resposta
                    </button>
                  </div>
                </div>
              )}

              {tab === "filters" && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCreateFilter}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] space-y-3"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Criar Novo Filtro / Regra Automática</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={fName}
                        onChange={(e) => setFName(e.target.value)}
                        placeholder="Nome da regra (ex: Notas Fiscais)"
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={fFrom}
                        onChange={(e) => setFFrom(e.target.value)}
                        placeholder="Remetente contém..."
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={fSubject}
                        onChange={(e) => setFSubject(e.target.value)}
                        placeholder="Assunto contém..."
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-700 dark:text-zinc-300">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={fArchive} onChange={(e) => setFArchive(e.target.checked)} />
                        Pular Entrada (Arquivar)
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={fMarkRead} onChange={(e) => setFMarkRead(e.target.checked)} />
                        Marcar como lido
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={fStar} onChange={(e) => setFStar(e.target.checked)} />
                        Marcar com estrela
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={fDelete} onChange={(e) => setFDelete(e.target.checked)} />
                        Excluir automaticamente
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={fLabel}
                        onChange={(e) => setFLabel(e.target.value)}
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      >
                        <option value="">Aplicar etiqueta (opcional)...</option>
                        {labels.map((l) => (
                          <option key={l.id} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="email"
                        value={fForward}
                        onChange={(e) => setFForward(e.target.value)}
                        placeholder="Encaminhar para (opcional)..."
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Criar Filtro
                      </button>
                      {filters.length > 0 && (
                        <button
                          type="button"
                          disabled={applyingFilters}
                          onClick={handleApplyFiltersNow}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {applyingFilters ? "Aplicando..." : "Aplicar Regras nas Mensagens Agora"}
                        </button>
                      )}
                    </div>
                    {filterApplyMsg && (
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        {filterApplyMsg}
                      </p>
                    )}
                  </form>

                  <div className="space-y-2">
                    {filters.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">Nenhum filtro criado ainda.</p>
                    ) : (
                      filters.map((f) => (
                        <div
                          key={f.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{f.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {f.matchFrom && `De: "${f.matchFrom}" `}
                              {f.matchSubject && `Assunto: "${f.matchSubject}" `}
                              → {[f.actionArchive && "Arquivar", f.actionMarkRead && "Lido", f.actionStar && "Estrela", f.actionLabel && `Etiqueta ${f.actionLabel}`, f.actionDelete && "Excluir", f.actionForwardTo && `Encaminhar ${f.actionForwardTo}`].filter(Boolean).join(", ")}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteFilter(f.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === "forwarding" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] space-y-4">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.forwardEnabled)}
                        onChange={(e) => setDraft({ ...draft, forwardEnabled: e.target.checked })}
                        className="rounded text-[#2563EB]"
                      />
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          Ativar encaminhamento automático
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Encaminha uma cópia de todos os novos e-mails recebidos em <strong>{mailboxEmail}</strong> para o endereço abaixo.
                        </p>
                      </div>
                    </label>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1.5">
                        Encaminhar para o e-mail
                      </label>
                      <input
                        type="email"
                        value={draft.forwardTo || ""}
                        onChange={(e) => setDraft({ ...draft, forwardTo: e.target.value })}
                        placeholder="ex: destino@empresa.com.br"
                        className="w-full px-3.5 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-[#18181C] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-3">
                      {savedOk && <span className="text-xs font-semibold text-emerald-500">Salvo!</span>}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => persistPrefs(draft)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
                      >
                        {saving ? "Salvando..." : "Salvar Encaminhamento"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {tab === "blocked" && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02]">
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      Remetentes Bloqueados
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Mensagens destes endereços vão automaticamente para Spam/Lixeira. Você pode desbloquear a qualquer momento.
                    </p>
                  </div>
                  <div className="space-y-2">
                    {filters.filter((f) => f.actionDelete || f.name.toLowerCase().startsWith("bloqueado:")).length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Nenhum remetente bloqueado nesta caixa.
                      </p>
                    ) : (
                      filters
                        .filter((f) => f.actionDelete || f.name.toLowerCase().startsWith("bloqueado:"))
                        .map((f) => (
                          <div
                            key={f.id}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">
                                {f.matchFrom || f.name}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400">{f.name}</p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/filters?id=${encodeURIComponent(f.id)}`, {
                                  method: "DELETE",
                                });
                                setFilters((prev) => prev.filter((item) => item.id !== f.id));
                              }}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer shrink-0"
                            >
                              Desbloquear
                            </button>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}

              {tab === "storage" && (() => {
                const usedMb = storageInfo?.usedMb ?? 0;
                const quotaMb = Math.max(1, storageInfo?.quotaMb ?? 1024);
                const pct = Math.min(100, Math.round((usedMb / quotaMb) * 100));
                const fmt = (mb: number) =>
                  mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
                const folderEntries = [
                  { key: "inbox", label: "Caixa de Entrada" },
                  { key: "sent", label: "Enviados" },
                  { key: "archived", label: "Arquivados" },
                  { key: "snoozed", label: "Adiados" },
                  { key: "drafts", label: "Rascunhos" },
                  { key: "spam", label: "Spam" },
                  { key: "trash", label: "Lixeira" },
                ];
                return (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Armazenamento da Caixa
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {mailboxEmail} • {storageInfo?.messageCount ?? 0} mensagem(ns) carregadas
                          </p>
                        </div>
                        <span className="text-sm font-bold text-[#2563EB]">{pct}%</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2563EB] transition-all"
                          style={{ width: `${Math.max(pct, usedMb > 0 ? 3 : 0)}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-300 font-medium">
                        {fmt(usedMb)} usados de {fmt(quotaMb)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {folderEntries.map((fe) => (
                        <div
                          key={fe.key}
                          className="p-3 rounded-xl border border-slate-200 dark:border-white/10 text-xs flex items-center justify-between"
                        >
                          <span className="text-slate-600 dark:text-zinc-400">{fe.label}</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {storageInfo?.folderCounts?.[fe.key] ?? 0}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {tab === "templates" && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleCreateTemplate}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] space-y-3"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white">Novo Template de Resposta Rápida</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={tName}
                        onChange={(e) => setTName(e.target.value)}
                        placeholder="Nome do template (ex: Boas-vindas Produtor)"
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={tSubject}
                        onChange={(e) => setTSubject(e.target.value)}
                        placeholder="Assunto padrão (opcional)"
                        className="px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                      />
                    </div>
                    <textarea
                      rows={4}
                      required
                      value={tBody}
                      onChange={(e) => setTBody(e.target.value)}
                      placeholder="Corpo do template..."
                      className="w-full px-3 py-2 rounded-xl text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Salvar Template
                    </button>
                  </form>

                  <div className="space-y-2">
                    {templates.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-4">
                        Nenhum template salvo ainda. Você também pode salvar direto pelo botão Templates no compositor!
                      </p>
                    ) : (
                      templates.map((t) => (
                        <div
                          key={t.id}
                          className="p-3.5 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white">{t.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              {t.subject || "(Sem assunto)"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteTemplate(t.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
