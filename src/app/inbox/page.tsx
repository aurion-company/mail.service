"use client";

import React, { useEffect, useState, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { ContactAvatar } from "@/components/ContactAvatar";
import {
  Search,
  Plus,
  Inbox,
  Star,
  Clock,
  Send,
  FileText,
  Archive,
  AlertOctagon,
  Trash2,
  Tag,
  Reply,
  Forward,
  MailOpen,
  Paperclip,
  X,
  Minimize2,
  Bold,
  Italic,
  Underline,
  List,
  Link as LinkIcon,
  RefreshCw,
  ChevronDown,
  HelpCircle,
} from "lucide-react";

interface MessageItem {
  id: string;
  mailbox: string;
  folder: string;
  labels: string[];
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  preview: string;
  htmlBody: string;
  unread: boolean;
  starred: boolean;
  hasAttachments: boolean;
  attachments?: { name: string; size: string; type: string }[];
  receivedAt: string;
  timeLabel: string;
}

interface MailboxItem {
  id: string;
  email: string;
  displayName: string;
}

interface LabelItem {
  id: string;
  mailboxEmail: string;
  name: string;
  color: string;
}

const LABEL_COLORS = [
  { hex: "#2563EB", name: "Azul" },
  { hex: "#10B981", name: "Esmeralda" },
  { hex: "#F59E0B", name: "Âmbar" },
  { hex: "#EF4444", name: "Vermelho" },
  { hex: "#8B5CF6", name: "Roxo" },
  { hex: "#06B6D4", name: "Ciano" },
];

const FOLDERS = [
  { id: "inbox", label: "Entrada", icon: Inbox },
  { id: "starred", label: "Com Estrela", icon: Star },
  { id: "snoozed", label: "Adiados", icon: Clock },
  { id: "sent", label: "Enviados", icon: Send },
  { id: "drafts", label: "Rascunhos", icon: FileText },
  { id: "archived", label: "Arquivados", icon: Archive },
  { id: "spam", label: "Spam", icon: AlertOctagon },
  { id: "trash", label: "Lixeira", icon: Trash2 },
];

export default function InboxPage() {
  const [mailboxes, setMailboxes] = useState<MailboxItem[]>([]);
  const [activeMailbox, setActiveMailbox] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [activeFolder, setActiveFolder] = useState<string>("inbox");
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [selectedBulk, setSelectedBulk] = useState<string[]>([]);
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Modal personalizado de Nova Pasta / Etiqueta
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#2563EB");
  const [savingLabel, setSavingLabel] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);

  // Compose modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMinimized, setComposeMinimized] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeCc, setComposeCc] = useState("");
  const [composeBcc, setComposeBcc] = useState("");
  const [showCc, setShowCc] = useState(false);
  const [showBcc, setShowBcc] = useState(false);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeAttachments, setComposeAttachments] = useState<
    { filename: string; content: string; contentType: string; sizeLabel: string }[]
  >([]);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [composeError, setComposeError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/auth/me").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/admin/mailboxes").then((r) => r.json()),
    ]).then(([authData, mbxData]) => {
      const user = authData?.user;
      const allMailboxes: MailboxItem[] = mbxData.mailboxes || [];
      if (user?.role === "SUPER_ADMIN") {
        setIsAdmin(true);
        setMailboxes(allMailboxes);
        if (allMailboxes.length > 0) {
          setActiveMailbox(allMailboxes[0].email);
        } else if (user?.email) {
          setActiveMailbox(user.email);
        }
      } else if (user?.allowedMailboxes?.length) {
        setIsAdmin(false);
        const allowed = allMailboxes.filter((m) =>
          user.allowedMailboxes.includes(m.email)
        );
        setMailboxes(
          allowed.length > 0
            ? allowed
            : [{ id: "self", email: user.email, displayName: user.name }]
        );
        setActiveMailbox(user.allowedMailboxes[0]);
      }
    });
  }, []);

  const loadLabels = async (mailboxEmail: string) => {
    if (!mailboxEmail) return;
    try {
      const res = await fetch(`/api/v1/labels?mailbox=${encodeURIComponent(mailboxEmail)}`);
      if (res.ok) {
        const data = await res.json();
        setLabels(data.labels || []);
      }
    } catch {
      // ignora erro de rede temporário
    }
  };

  useEffect(() => {
    if (activeMailbox) {
      loadLabels(activeMailbox);
    }
  }, [activeMailbox]);

  const handleCreateLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabelName.trim();
    if (!trimmed) {
      setLabelError("Digite um nome para a pasta/etiqueta.");
      return;
    }
    setSavingLabel(true);
    setLabelError(null);
    try {
      const res = await fetch("/api/v1/labels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mailbox: activeMailbox,
          name: trimmed,
          color: newLabelColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLabelError(data.error || "Não foi possível criar a pasta/etiqueta.");
        return;
      }
      if (data.label) {
        setLabels((prev) => [...prev, data.label]);
      }
      setNewLabelName("");
      setNewLabelColor("#2563EB");
      setLabelModalOpen(false);
    } finally {
      setSavingLabel(false);
    }
  };

  const handleDeleteLabel = async (id: string, name: string) => {
    await fetch(`/api/v1/labels?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setLabels((prev) => prev.filter((l) => l.id !== id));
    if (activeLabel === name) {
      setActiveLabel(null);
    }
  };

  const loadMessages = async () => {
    if (!activeMailbox) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        mailbox: activeMailbox,
        folder: activeFolder,
        q: search,
      });
      if (activeLabel) params.set("label", activeLabel);
      const res = await fetch(`/api/v1/messages?${params.toString()}`);
      const data = await res.json();
      const list: MessageItem[] = data.messages || [];
      setMessages(list);
      if (list.length > 0 && !list.some((m) => m.id === selectedId)) {
        setSelectedId(list[0].id);
      } else if (list.length === 0) {
        setSelectedId(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMailbox, activeFolder, activeLabel, search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const displayedMessages = onlyUnread ? messages.filter((m) => m.unread) : messages;
  const selectedMessage = displayedMessages.find((m) => m.id === selectedId) || null;

  const updateMessage = async (id: string, patch: Partial<MessageItem>) => {
    await fetch("/api/v1/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleSelectMessage = (msg: MessageItem) => {
    setSelectedId(msg.id);
    if (msg.unread) {
      updateMessage(msg.id, { unread: false });
    }
  };

  const applyFormat = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    if (editorRef.current) {
      setComposeBody(editorRef.current.innerHTML);
    }
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
    const label = linkText.trim() || href;
    editorRef.current?.focus();
    document.execCommand(
      "insertHTML",
      false,
      `<a href="${href}" target="_blank" style="color:#2563EB;text-decoration:underline;">${label}</a>`
    );
    if (editorRef.current) {
      setComposeBody(editorRef.current.innerHTML);
    }
    setLinkUrl("");
    setLinkText("");
    setLinkPopoverOpen(false);
  };

  const handleAttachFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setComposeError(null);

    files.forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        setComposeError(`O arquivo "${file.name}" excede o limite de 10 MB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        const sizeLabel =
          file.size >= 1024 * 1024
            ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`;
        setComposeAttachments((prev) => [
          ...prev,
          {
            filename: file.name,
            content: base64,
            contentType: file.type || "application/octet-stream",
            sizeLabel,
          },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  const handleSendCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeSubject.trim()) return;
    setSending(true);
    setComposeError(null);
    const htmlContent = editorRef.current?.innerHTML || composeBody;
    const textContent = editorRef.current?.innerText || composeBody.replace(/<[^>]+>/g, "");
    try {
      const res = await fetch("/api/v1/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          internalWebmail: true,
          from: activeMailbox,
          to: composeTo.split(",").map((s) => s.trim()).filter(Boolean),
          cc: composeCc ? composeCc.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
          bcc: composeBcc ? composeBcc.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
          subject: composeSubject,
          html: `<div style="font-family:Inter,Arial,sans-serif;line-height:1.6;">${htmlContent}</div>`,
          text: textContent,
          attachments: composeAttachments.map((a) => ({
            filename: a.filename,
            content: a.content,
            encoding: "base64" as const,
            contentType: a.contentType,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposeError(data.error || "Não foi possível enviar o e-mail.");
        return;
      }
      setComposeOpen(false);
      setComposeTo("");
      setComposeCc("");
      setComposeBcc("");
      setShowCc(false);
      setShowBcc(false);
      setComposeSubject("");
      setComposeBody("");
      setComposeAttachments([]);
      if (editorRef.current) editorRef.current.innerHTML = "";
      if (activeFolder === "sent") loadMessages();
    } finally {
      setSending(false);
    }
  };

  const openReply = (msg: MessageItem) => {
    setComposeTo(msg.fromEmail);
    setComposeSubject(msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`);
    const quoted = `<br/><br/><div style="color:#64748B;border-left:2px solid #cbd5e1;padding-left:10px;">Em ${msg.timeLabel}, ${msg.fromName} escreveu:<br/>${msg.preview}</div>`;
    setComposeBody(quoted);
    setComposeError(null);
    setComposeOpen(true);
    setComposeMinimized(false);
    setTimeout(() => {
      if (editorRef.current) editorRef.current.innerHTML = quoted;
    }, 30);
  };

  const initials = (name: string) =>
    name
      .split(" ")
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

  return (
    <AppShell
      centerSlot={
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar e-mails (pressione / para focar)"
            className="w-full pl-10 pr-14 py-1.5 text-sm bg-slate-100 dark:bg-slate-800/80 border border-transparent focus:border-[#2563EB] focus:bg-white dark:focus:bg-slate-900 rounded-full outline-none transition-all text-[#0F172A] dark:text-slate-100 placeholder:text-[#64748B]"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-slate-700 border border-[#E2E8F0] dark:border-slate-600 text-[#64748B] dark:text-slate-300">
            ⌘K
          </kbd>
        </div>
      }
      rightSlot={
        isAdmin ? (
          <div className="relative flex items-center">
            <select
              value={activeMailbox}
              onChange={(e) => setActiveMailbox(e.target.value)}
              className="appearance-none bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded-lg pl-3 pr-8 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 outline-none focus:border-[#2563EB] cursor-pointer"
            >
              {mailboxes.length > 0 ? (
                mailboxes.map((m) => (
                  <option key={m.id} value={m.email}>
                    {m.email}
                  </option>
                ))
              ) : (
                <option value="contato@moovatickets.com.br">contato@moovatickets.com.br</option>
              )}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 pointer-events-none" />
          </div>
        ) : (
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100">
            {activeMailbox}
          </span>
        )
      }
    >
      <div className="flex-1 flex h-[calc(100vh-3.5rem)] overflow-hidden">
        {/* Coluna 1: Sidebar de Navegação (220px) */}
        <aside className="w-[220px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-slate-800 flex flex-col justify-between p-3 overflow-y-auto">
          <div className="space-y-4">
            <button
              onClick={() => {
                setComposeOpen(true);
                setComposeMinimized(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1E40AF] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Escrever
            </button>

            <div className="space-y-0.5">
              {FOLDERS.map((f) => {
                const Icon = f.icon;
                const active = !activeLabel && activeFolder === f.id;
                const count =
                  f.id === "inbox"
                    ? messages.filter((m) => m.folder === "inbox" && m.unread).length
                    : 0;
                return (
                  <button
                    key={f.id}
                    onClick={() => {
                      setActiveLabel(null);
                      setActiveFolder(f.id);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-400"
                        : "text-[#475569] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {f.label}
                    </span>
                    {count > 0 && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] dark:bg-blue-900 dark:text-blue-300">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800">
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Pastas / Labels
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewLabelName("");
                    setNewLabelColor("#2563EB");
                    setLabelError(null);
                    setLabelModalOpen(true);
                  }}
                  title="Criar nova pasta / etiqueta"
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[#64748B] hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-0.5">
                {labels.map((label) => {
                  const isActiveLabel = activeLabel === label.name;
                  return (
                    <div
                      key={label.id}
                      onClick={() => setActiveLabel(isActiveLabel ? null : label.name)}
                      className={`group flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                        isActiveLabel
                          ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950/60 dark:text-blue-300"
                          : "text-[#475569] dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Tag className="w-3.5 h-3.5 shrink-0" style={{ color: label.color }} />
                        <span className="truncate">{label.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteLabel(label.id, label.name);
                        }}
                        title={`Remover ${label.name}`}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-slate-400 hover:text-red-500 transition-opacity cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2">
            <div className="px-1">
              <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                <span>Armazenamento</span>
                <span className="font-medium">1.4 GB / 10 GB</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full w-[14%] bg-[#2563EB] rounded-full" />
              </div>
            </div>
            <div className="flex items-center justify-between px-1 text-[11px] text-[#64748B]">
              <span>Stalwart JMAP</span>
              <span className="inline-flex items-center gap-1">
                <HelpCircle className="w-3 h-3" /> Atalhos (?)
              </span>
            </div>
          </div>
        </aside>

        {/* Coluna 2: Lista de Mensagens (360px) */}
        <section className="w-[360px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-slate-800 flex flex-col">
          <div className="h-12 px-3 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={
                  displayedMessages.length > 0 &&
                  selectedBulk.length === displayedMessages.length
                }
                onChange={(e) =>
                  setSelectedBulk(e.target.checked ? displayedMessages.map((m) => m.id) : [])
                }
                className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
              />
              <button
                onClick={loadMessages}
                title="Atualizar"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-[#64748B] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                onClick={() => setOnlyUnread(!onlyUnread)}
                className={`text-xs px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  onlyUnread
                    ? "bg-[#EFF6FF] text-[#1D4ED8] dark:bg-blue-950 dark:text-blue-300"
                    : "text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                Não lidos
              </button>
            </div>
            <span className="text-xs text-[#64748B]">
              1 - {displayedMessages.length} de {displayedMessages.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-slate-800">
            {displayedMessages.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Nenhuma mensagem nesta pasta.
              </div>
            ) : (
              displayedMessages.map((msg) => {
                const isSelected = msg.id === selectedId;
                return (
                  <div
                    key={msg.id}
                    onClick={() => handleSelectMessage(msg)}
                    className={`p-3.5 cursor-pointer transition-colors relative ${
                      isSelected
                        ? "bg-[#EFF6FF]/70 dark:bg-blue-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex flex-col items-center gap-2 pt-0.5">
                        <input
                          type="checkbox"
                          checked={selectedBulk.includes(msg.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBulk((prev) => [...prev, msg.id]);
                            } else {
                              setSelectedBulk((prev) => prev.filter((id) => id !== msg.id));
                            }
                          }}
                          className="rounded border-slate-300 text-[#2563EB]"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateMessage(msg.id, { starred: !msg.starred });
                          }}
                          className="cursor-pointer"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              msg.starred
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-300 hover:text-slate-400"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm truncate ${
                              msg.unread
                                ? "font-bold text-[#0F172A] dark:text-white"
                                : "font-medium text-[#334155] dark:text-slate-300"
                            }`}
                          >
                            {msg.fromName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {msg.unread && (
                              <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                            )}
                            <span className="text-[11px] text-[#64748B]">{msg.timeLabel}</span>
                          </div>
                        </div>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            msg.unread
                              ? "font-semibold text-[#0F172A] dark:text-slate-100"
                              : "text-[#475569] dark:text-slate-400"
                          }`}
                        >
                          {msg.subject}
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-slate-500 truncate mt-1">
                          {msg.preview}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Coluna 3: Painel de Leitura */}
        <section className="flex-1 bg-[#F8FAFC] dark:bg-[#0B1120] flex flex-col overflow-hidden">
          {selectedMessage ? (
            <>
              <div className="h-12 px-5 bg-white dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => openReply(selectedMessage)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] dark:bg-blue-950 dark:text-blue-300 transition-colors cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    Responder
                  </button>
                  <button
                    onClick={() => {
                      setComposeTo("");
                      setComposeSubject(`Fwd: ${selectedMessage.subject}`);
                      const fwd = `<br/><br/><div style="color:#64748B;border-left:2px solid #cbd5e1;padding-left:10px;">--- Mensagem encaminhada de ${selectedMessage.fromEmail} ---<br/>${selectedMessage.preview}</div>`;
                      setComposeBody(fwd);
                      setComposeError(null);
                      setComposeOpen(true);
                      setComposeMinimized(false);
                      setTimeout(() => {
                        if (editorRef.current) editorRef.current.innerHTML = fwd;
                      }, 30);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    Encaminhar
                  </button>
                  <button
                    onClick={() => updateMessage(selectedMessage.id, { folder: "spam" })}
                    className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Marcar como Spam"
                  >
                    <AlertOctagon className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => updateMessage(selectedMessage.id, { folder: "trash" })}
                    className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Excluir"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => updateMessage(selectedMessage.id, { unread: true })}
                    className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Marcar como não lido"
                  >
                    <MailOpen className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="max-w-3xl mx-auto bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-xs p-6 space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">
                          {selectedMessage.subject}
                        </h1>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300">
                          {selectedMessage.folder} ×
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0] dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <ContactAvatar
                        email={selectedMessage.fromEmail}
                        name={selectedMessage.fromName}
                        size="md"
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                          {selectedMessage.fromName}{" "}
                          <span className="font-normal text-[#64748B]">
                            &lt;{selectedMessage.fromEmail}&gt;
                          </span>
                        </div>
                        <div className="text-xs text-[#64748B]">
                          Para: {selectedMessage.toEmail}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-[#64748B]">{selectedMessage.timeLabel}</span>
                  </div>

                  <div
                    className="prose prose-sm dark:prose-invert max-w-none text-[#334155] dark:text-slate-300 leading-relaxed space-y-3"
                    dangerouslySetInnerHTML={{ __html: selectedMessage.htmlBody }}
                  />

                  {selectedMessage.attachments && selectedMessage.attachments.length > 0 && (
                    <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-800">
                      <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" />
                        Anexos ({selectedMessage.attachments.length})
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {selectedMessage.attachments.map((att) => (
                          <div
                            key={att.name}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-[#2563EB] transition-colors cursor-pointer"
                          >
                            <FileText className="w-4 h-4 text-[#2563EB]" />
                            <div>
                              <p className="text-xs font-medium text-[#0F172A] dark:text-slate-100">
                                {att.name}
                              </p>
                              <p className="text-[10px] text-[#64748B]">{att.size}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-[#64748B] gap-2">
              <Inbox className="w-10 h-10 opacity-30" />
              <p className="text-sm">Selecione uma mensagem para ler</p>
            </div>
          )}
        </section>
      </div>

      {/* Compositor Flutuante (Bottom-Right Modal) */}
      {composeOpen && (
        <div
          className={`fixed bottom-0 right-6 z-50 w-[580px] max-w-[calc(100vw-2rem)] bg-white dark:bg-[#111114] rounded-t-2xl shadow-2xl border border-[#E2E8F0] dark:border-[#232327] overflow-hidden transition-all ${
            composeMinimized ? "h-12" : "h-[540px] flex flex-col"
          }`}
        >
          {/* Cabeçalho */}
          <div className="h-12 px-5 bg-[#111827] dark:bg-[#18181C] border-b border-white/[0.06] text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Send className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="text-xs font-bold tracking-wide">Nova Mensagem</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setComposeMinimized(!composeMinimized)}
                title={composeMinimized ? "Expandir" : "Minimizar"}
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                title="Fechar"
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!composeMinimized && (
            <form onSubmit={handleSendCompose} className="flex-1 flex flex-col min-h-0">
              {composeError && (
                <div className="mx-4 mt-3 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-medium flex items-center justify-between">
                  <span>{composeError}</span>
                  <button
                    type="button"
                    onClick={() => setComposeError(null)}
                    className="p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Campos separados com espaçamento limpo */}
              <div className="px-4 pt-3 pb-2 space-y-2 border-b border-[#E2E8F0] dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.015]">
                {/* De */}
                <div className="flex items-center gap-3 text-xs px-1">
                  <span className="text-[#64748B] dark:text-zinc-400 font-semibold w-16 shrink-0">
                    De
                  </span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.07] font-medium text-[#0F172A] dark:text-zinc-100 text-xs">
                    {activeMailbox}
                  </span>
                </div>

                {/* Para */}
                <div className="flex items-center gap-3 text-xs">
                  <label className="text-[#64748B] dark:text-zinc-400 font-semibold w-16 shrink-0 pl-1">
                    Para
                  </label>
                  <div className="flex-1 flex items-center gap-2 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-1.5 focus-within:border-[#2563EB] transition-colors">
                    <input
                      type="text"
                      required
                      value={composeTo}
                      onChange={(e) => setComposeTo(e.target.value)}
                      placeholder="destinatario@empresa.com.br"
                      className="flex-1 bg-transparent outline-none text-[#0F172A] dark:text-white text-xs"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowCc((v) => !v)}
                        className={`px-1.5 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                          showCc
                            ? "bg-blue-500/15 text-[#2563EB]"
                            : "text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                        }`}
                      >
                        Cc
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowBcc((v) => !v)}
                        className={`px-1.5 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                          showBcc
                            ? "bg-blue-500/15 text-[#2563EB]"
                            : "text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                        }`}
                      >
                        Cco
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cc separado */}
                {showCc && (
                  <div className="flex items-center gap-3 text-xs">
                    <label className="text-[#64748B] dark:text-zinc-400 font-semibold w-16 shrink-0 pl-1">
                      Cc
                    </label>
                    <input
                      type="text"
                      value={composeCc}
                      onChange={(e) => setComposeCc(e.target.value)}
                      placeholder="copia1@empresa.com, copia2@empresa.com"
                      className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-1.5 outline-none focus:border-[#2563EB] text-[#0F172A] dark:text-white text-xs"
                    />
                  </div>
                )}

                {/* Cco separado */}
                {showBcc && (
                  <div className="flex items-center gap-3 text-xs">
                    <label className="text-[#64748B] dark:text-zinc-400 font-semibold w-16 shrink-0 pl-1">
                      Cco
                    </label>
                    <input
                      type="text"
                      value={composeBcc}
                      onChange={(e) => setComposeBcc(e.target.value)}
                      placeholder="copia.oculta@empresa.com"
                      className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-1.5 outline-none focus:border-[#2563EB] text-[#0F172A] dark:text-white text-xs"
                    />
                  </div>
                )}

                {/* Assunto separado */}
                <div className="flex items-center gap-3 text-xs">
                  <label className="text-[#64748B] dark:text-zinc-400 font-semibold w-16 shrink-0 pl-1">
                    Assunto
                  </label>
                  <input
                    type="text"
                    required
                    value={composeSubject}
                    onChange={(e) => setComposeSubject(e.target.value)}
                    placeholder="Digite o assunto da mensagem..."
                    className="flex-1 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-1.5 outline-none focus:border-[#2563EB] font-medium text-[#0F172A] dark:text-white text-xs"
                  />
                </div>
              </div>

              {/* Editor Rich Text (Negrito, Itálico, Sublinhado, Lista, Links funcionais) */}
              <div className="relative flex-1 overflow-y-auto">
                {!composeBody && (
                  <span className="pointer-events-none absolute top-3.5 left-4 text-sm text-[#94A3B8] dark:text-zinc-500">
                    Escreva sua mensagem...
                  </span>
                )}
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={(e) => setComposeBody(e.currentTarget.innerHTML)}
                  className="min-h-full p-4 text-sm outline-none text-[#0F172A] dark:text-zinc-100 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_a]:text-[#2563EB] [&_a]:underline"
                />
              </div>

              {/* Chips de Anexos */}
              {composeAttachments.length > 0 && (
                <div className="px-4 py-2 border-t border-[#E2E8F0] dark:border-white/[0.06] flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-white/[0.02]">
                  {composeAttachments.map((att, idx) => (
                    <span
                      key={`${att.filename}-${idx}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-white/[0.07] border border-[#E2E8F0] dark:border-white/10 text-[#0F172A] dark:text-zinc-200"
                    >
                      <Paperclip className="w-3 h-3 text-[#2563EB]" />
                      <span className="max-w-[160px] truncate">{att.filename}</span>
                      <span className="text-[10px] text-[#64748B] dark:text-zinc-400">
                        ({att.sizeLabel})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setComposeAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Popover Inline de Inserir Link */}
              {linkPopoverOpen && (
                <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-slate-50 dark:bg-[#18181C] flex items-center gap-2">
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Texto do link"
                    className="w-36 px-2.5 py-1.5 rounded-lg text-xs border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://exemplo.com.br"
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white cursor-pointer"
                  >
                    Inserir
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkPopoverOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Barra inferior de formatação + anexos + Enviar */}
              <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between bg-slate-50 dark:bg-[#151519] shrink-0">
                <div className="flex items-center gap-1 text-[#64748B] dark:text-zinc-400">
                  <button
                    type="button"
                    title="Negrito (Ctrl+B)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat("bold")}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Itálico (Ctrl+I)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat("italic")}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Sublinhado (Ctrl+U)"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat("underline")}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Lista com marcadores"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFormat("insertUnorderedList")}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white rounded-lg transition-colors cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Inserir link"
                    onClick={() => setLinkPopoverOpen((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      linkPopoverOpen
                        ? "bg-blue-500/15 text-[#2563EB]"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#0F172A] dark:hover:text-white"
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Anexar arquivo (PDF, imagem, etc. até 10 MB)"
                    onClick={() => attachInputRef.current?.click()}
                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#2563EB] rounded-lg transition-colors cursor-pointer"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={attachInputRef}
                    type="file"
                    multiple
                    onChange={handleAttachFiles}
                    className="hidden"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? "Enviando..." : "Enviar"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Modal Personalizado: Nova Pasta / Etiqueta */}
      {labelModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLabelModalOpen(false)}
        >
          <form
            onSubmit={handleCreateLabel}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111114] border border-[#E2E8F0] dark:border-[#232327] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${newLabelColor}22`, color: newLabelColor }}
                >
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    Nova Pasta / Etiqueta
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-zinc-400">
                    Salva no banco de dados para {activeMailbox || "esta caixa"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLabelModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {labelError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 dark:text-red-300 text-xs font-medium">
                  {labelError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334155] dark:text-zinc-300">
                  Nome da Pasta ou Etiqueta
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={36}
                  value={newLabelName}
                  onChange={(e) => setNewLabelName(e.target.value)}
                  placeholder="Ex: VIP, Contratos, Notas Fiscais..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/[0.04] text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#334155] dark:text-zinc-300">
                  Cor da Etiqueta
                </label>
                <div className="flex items-center gap-2.5">
                  {LABEL_COLORS.map((c) => {
                    const selected = newLabelColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => setNewLabelColor(c.hex)}
                        className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                          selected ? "scale-110 ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#111114] ring-white" : "opacity-75 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Preview */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-[#E2E8F0] dark:border-white/[0.06] flex items-center justify-between">
                <span className="text-[11px] text-[#64748B] dark:text-zinc-400">Prévia na barra lateral:</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-white/[0.06] text-[#0F172A] dark:text-white border border-slate-200 dark:border-white/10">
                  <Tag className="w-3.5 h-3.5" style={{ color: newLabelColor }} />
                  {newLabelName.trim() || "Nova Etiqueta"}
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLabelModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B] dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingLabel || !newLabelName.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingLabel ? "Salvando..." : "Criar Etiqueta"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
