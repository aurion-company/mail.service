"use client";

import React, { useEffect, useState, useRef } from "react";
import { AppShell } from "@/components/AppShell";
import { ContactAvatar } from "@/components/ContactAvatar";
import {
  WebmailSettingsDrawer,
  type WebmailPrefs,
  type EmailTemplateItem,
} from "@/components/WebmailSettingsDrawer";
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
  ReplyAll,
  Forward,
  MailOpen,
  MoreHorizontal,
  Flag,
  Ban,
  Printer,
  Download,
  Copy,
  Code2,
  FolderInput,
  Filter,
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
  Settings,
  Maximize2,
  FileCode2,
  Undo2,
  CheckCheck,
  Smile,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Sparkles,
} from "lucide-react";

const QUICK_EMOJIS = ["💖", "👍", "🔥", "😄", "🙌", "😊", "🎉", "🚀"];

function detectPhishingRisk(msg: { subject: string; fromEmail: string; htmlBody: string }): string | null {
  const combined = `${msg.subject} ${msg.htmlBody}`.toLowerCase();
  const hasUrgentCreds =
    /(sua conta será bloqueada|verifique sua senha|atualize seu cartão|pix bloqueado|clique imediatamente|verify your password|account suspended)/i.test(
      combined
    );
  const hasSuspiciousLink = /https?:\/\/[^\s"']+\.(xyz|top|click|gq|tk|ml)\b/i.test(combined);
  if (hasUrgentCreds && hasSuspiciousLink) {
    return "Possível tentativa de Phishing detectada (link suspeito + pedido urgente de credenciais). Evite clicar em links ou informar senhas.";
  }
  if (hasSuspiciousLink) {
    return "Esta mensagem contém um link para um domínio de alto risco. Verifique o remetente antes de clicar.";
  }
  return null;
}

function EmailBodyViewer({ html }: { html: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(220);

  const isRichHtml = /<(table|html|head|body|style)\b|bgcolor\s*=|background(-color)?\s*:/i.test(
    html || ""
  );

  const wrappedDoc = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<base target="_blank" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #0f172a;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 14px;
    line-height: 1.55;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .email-root {
    padding: 16px 20px;
    box-sizing: border-box;
    max-width: 100%;
    overflow-x: auto;
  }
  img { max-width: 100% !important; height: auto !important; }
  table { max-width: 100% !important; }
  a { color: #2563eb; }
</style>
</head>
<body><div class="email-root">${html || ""}</div></body>
</html>`;

  const syncHeight = () => {
    const el = iframeRef.current;
    if (!el) return;
    try {
      const doc = el.contentDocument || el.contentWindow?.document;
      if (!doc) return;
      const measured = Math.max(
        doc.body?.scrollHeight || 0,
        doc.documentElement?.scrollHeight || 0
      );
      if (measured > 0) setHeight(measured + 8);
    } catch {
      // ignore cross-origin restrictions
    }
  };

  useEffect(() => {
    const t1 = setTimeout(syncHeight, 60);
    const t2 = setTimeout(syncHeight, 350);
    const t3 = setTimeout(syncHeight, 1000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [html]);

  if (!isRichHtml) {
    return (
      <div
        className="prose prose-sm dark:prose-invert max-w-none w-full overflow-x-auto break-words text-[#334155] dark:text-slate-300 leading-relaxed space-y-3 [&_img]:max-w-full [&_img]:h-auto [&_table]:max-w-full"
        dangerouslySetInnerHTML={{ __html: html || "" }}
      />
    );
  }

  return (
    <div className="w-full rounded-xl overflow-hidden bg-white border border-[#E2E8F0] dark:border-slate-700/60 shadow-xs">
      <iframe
        ref={iframeRef}
        title="Conteúdo do e-mail"
        srcDoc={wrappedDoc}
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={syncHeight}
        style={{ width: "100%", height: `${height}px`, border: 0, display: "block" }}
      />
    </div>
  );
}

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
  attachments?: {
    name: string;
    size: string;
    type: string;
    blobId?: string;
    accountId?: string;
  }[];
  reactions?: Record<string, number>;
  receivedAt: string;
  timeLabel: string;
}

interface MailboxItem {
  id: string;
  email: string;
  displayName: string;
  role?: string;
  domainName?: string;
  quotaMb?: number;
  usedMb?: number;
  isInternal?: boolean;
}

function formatStorageMb(mb: number): string {
  if (mb >= 1024) {
    const gb = mb / 1024;
    return Number.isInteger(gb) ? `${gb} GB` : `${gb.toFixed(1)} GB`;
  }
  return `${Math.max(0, Math.round(mb))} MB`;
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
  const [selectedDomainFilter, setSelectedDomainFilter] = useState<string>("all");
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
  const [composeFullScreen, setComposeFullScreen] = useState(false);
  const [composeReadReceipt, setComposeReadReceipt] = useState(false);
  const [composeConfidential, setComposeConfidential] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [aiComposeOpen, setAiComposeOpen] = useState(false);
  const [aiInstruction, setAiInstruction] = useState("");
  const [aiComposing, setAiComposing] = useState(false);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [labelMenuOpen, setLabelMenuOpen] = useState(false);
  const [snoozeMenuOpen, setSnoozeMenuOpen] = useState(false);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [ruleMatchFrom, setRuleMatchFrom] = useState("");
  const [ruleAction, setRuleAction] = useState<"archive" | "markRead" | "star" | "delete">("archive");
  const [savingRule, setSavingRule] = useState(false);
  const [undoAction, setUndoAction] = useState<{
    messageId: string;
    previousFolder: string;
    label: string;
  } | null>(null);
  const undoActionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toolbarMenusRef = useRef<HTMLDivElement>(null);
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [savingTemplateName, setSavingTemplateName] = useState("");
  const [sending, setSending] = useState(false);

  // Configurações do Webmail (Quick Settings + Full Settings) + Templates + Undo Send
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [prefs, setPrefs] = useState<WebmailPrefs>({
    mailboxEmail: "",
    density: "default",
    inboxType: "default",
    undoSendSeconds: 10,
    hoverActions: true,
    defaultFont: "Inter",
    signatureEnabled: false,
    signatureHtml: "",
    autoReplyEnabled: false,
    autoReplySubject: "Ausência Temporária",
    autoReplyBody: "",
  });
  const [pendingUndoSend, setPendingUndoSend] = useState<{
    secondsLeft: number;
    to: string;
    payload: Record<string, unknown>;
    draftState: {
      to: string;
      cc: string;
      bcc: string;
      subject: string;
      body: string;
      attachments: { filename: string; content: string; contentType: string; sizeLabel: string }[];
    };
  } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
        // Sigilo: oculta caixas marcadas como PAYING_CLIENT (salvo se o domínio estiver marcado como Interno)
        const visibleMailboxes = allMailboxes.filter(
          (m) => m.role !== "PAYING_CLIENT" || m.isInternal === true
        );
        setMailboxes(visibleMailboxes);
        if (visibleMailboxes.length > 0) {
          setActiveMailbox(visibleMailboxes[0].email);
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
            : [
                {
                  id: "self",
                  email: user.email,
                  displayName: user.name,
                  quotaMb: authData?.mailboxQuota?.quotaMb ?? 1024,
                  usedMb: authData?.mailboxQuota?.usedMb ?? 0,
                },
              ]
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

  const loadTemplates = async (mailboxEmail: string) => {
    if (!mailboxEmail) return;
    try {
      const res = await fetch(`/api/v1/templates?mailbox=${encodeURIComponent(mailboxEmail)}`);
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } catch {
      // ignora
    }
  };

  useEffect(() => {
    if (activeMailbox) {
      loadLabels(activeMailbox);
      loadTemplates(activeMailbox);
      fetch(`/api/v1/preferences?mailbox=${encodeURIComponent(activeMailbox)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.preferences) setPrefs(d.preferences);
        })
        .catch(() => {});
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

  const sortedMessages = [...(onlyUnread ? messages.filter((m) => m.unread) : messages)].sort((a, b) => {
    if (prefs.inboxType === "unread_first" && a.unread !== b.unread) {
      return a.unread ? -1 : 1;
    }
    if (prefs.inboxType === "starred_first" && a.starred !== b.starred) {
      return a.starred ? -1 : 1;
    }
    return 0;
  });
  const normalizeThreadSubject = (subj: string) =>
    (subj || "")
      .replace(/^((re|fwd|enc|res|aw)\s*:\s*)+/i, "")
      .trim()
      .toLowerCase();

  const threadCounts: Record<string, number> = {};
  const displayedMessages = prefs.groupByConversation
    ? (() => {
        const seen = new Map<string, MessageItem>();
        for (const m of sortedMessages) {
          const key = normalizeThreadSubject(m.subject) || m.id;
          threadCounts[key] = (threadCounts[key] || 0) + 1;
          if (!seen.has(key)) seen.set(key, m);
        }
        return Array.from(seen.values());
      })()
    : sortedMessages;
  const selectedMessage =
    messages.find((m) => m.id === selectedId) ||
    displayedMessages.find((m) => m.id === selectedId) ||
    null;

  const activeMbxInfo = mailboxes.find(
    (m) => m.email.toLowerCase() === activeMailbox.toLowerCase()
  );
  const folderCounts = messages.reduce<Record<string, number>>((acc, m) => {
    acc[m.folder] = (acc[m.folder] || 0) + 1;
    return acc;
  }, {});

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

  const executeActualSend = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setComposeError(data.error || "Não foi possível enviar o e-mail.");
      return false;
    }
    if (activeFolder === "sent") loadMessages();
    return true;
  };

  const handleCancelUndoSend = () => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);
    if (pendingUndoSend) {
      const d = pendingUndoSend.draftState;
      setComposeTo(d.to);
      setComposeCc(d.cc);
      setComposeBcc(d.bcc);
      setComposeSubject(d.subject);
      setComposeBody(d.body);
      setComposeAttachments(d.attachments);
      setComposeOpen(true);
      setComposeMinimized(false);
      setTimeout(() => {
        if (editorRef.current) editorRef.current.innerHTML = d.body;
      }, 30);
    }
    setPendingUndoSend(null);
  };

  const handleAiCompose = async () => {
    if (!aiInstruction.trim() && !composeBody.trim()) return;
    setAiComposing(true);
    setComposeError(null);
    try {
      const res = await fetch("/api/v1/ai-compose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: aiInstruction.trim(),
          subject: composeSubject,
          currentBody: editorRef.current?.innerText || composeBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setComposeError(data.error || "IA temporariamente indisponível.");
        return;
      }
      if (data.subject && !composeSubject.trim()) setComposeSubject(data.subject);
      if (data.html) {
        setComposeBody(data.html);
        if (editorRef.current) editorRef.current.innerHTML = data.html;
      }
      setAiInstruction("");
      setAiComposeOpen(false);
    } finally {
      setAiComposing(false);
    }
  };

  const handleSaveCurrentAsTemplate = async () => {
    const name = savingTemplateName.trim();
    const htmlContent = editorRef.current?.innerHTML || composeBody;
    if (!name || !htmlContent.trim()) return;
    const res = await fetch("/api/v1/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mailboxEmail: activeMailbox,
        name,
        subject: composeSubject,
        htmlBody: htmlContent,
      }),
    });
    if (res.ok) {
      setSavingTemplateName("");
      setTemplateMenuOpen(false);
      loadTemplates(activeMailbox);
    }
  };

  const handleSendCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeSubject.trim()) return;
    setComposeError(null);
    const htmlContent = editorRef.current?.innerHTML || composeBody;
    const textContent = editorRef.current?.innerText || composeBody.replace(/<[^>]+>/g, "");

    const confidentialBanner = composeConfidential
      ? `<div style="margin-top:18px;padding:10px 14px;border-radius:10px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:12px;">🔒 <strong>Modo Confidencial:</strong> Esta mensagem contém informações privadas. Não encaminhe, copie ou imprima sem autorização do remetente.</div>`
      : "";

    const payload = {
      internalWebmail: true,
      from: activeMailbox,
      to: composeTo.split(",").map((s) => s.trim()).filter(Boolean),
      cc: composeCc ? composeCc.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
      bcc: composeBcc ? composeBcc.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
      subject: composeConfidential ? `[Confidencial] ${composeSubject}` : composeSubject,
      html: `<div style="font-family:${prefs.defaultFont || "Inter"},Arial,sans-serif;line-height:1.6;">${htmlContent}${confidentialBanner}</div>`,
      text: textContent,
      readReceipt: composeReadReceipt,
      attachments: composeAttachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        encoding: "base64" as const,
        contentType: a.contentType,
      })),
    };

    const draftSnapshot = {
      to: composeTo,
      cc: composeCc,
      bcc: composeBcc,
      subject: composeSubject,
      body: htmlContent,
      attachments: composeAttachments,
    };

    const resetComposer = () => {
      setComposeOpen(false);
      setComposeFullScreen(false);
      setComposeTo("");
      setComposeCc("");
      setComposeBcc("");
      setShowCc(false);
      setShowBcc(false);
      setComposeSubject("");
      setComposeBody("");
      setComposeAttachments([]);
      setComposeReadReceipt(false);
      setTemplateMenuOpen(false);
      if (editorRef.current) editorRef.current.innerHTML = "";
    };

    // Undo Send (Desfazer Envio) configurado (5s, 10s, 20s, 30s)
    if (prefs.undoSendSeconds > 0) {
      resetComposer();
      const totalSec = prefs.undoSendSeconds;
      setPendingUndoSend({
        secondsLeft: totalSec,
        to: draftSnapshot.to,
        payload,
        draftState: draftSnapshot,
      });

      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);

      undoIntervalRef.current = setInterval(() => {
        setPendingUndoSend((prev) =>
          prev && prev.secondsLeft > 1 ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : prev
        );
      }, 1000);

      undoTimerRef.current = setTimeout(async () => {
        if (undoIntervalRef.current) clearInterval(undoIntervalRef.current);
        setPendingUndoSend(null);
        await executeActualSend(payload);
      }, totalSec * 1000);
      return;
    }

    setSending(true);
    try {
      const ok = await executeActualSend(payload);
      if (ok) resetComposer();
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

  const showActionToast = (text: string) => {
    setActionToast(text);
    setTimeout(() => {
      setActionToast((prev) => (prev === text ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    if (!moreActionsOpen && !moveMenuOpen && !labelMenuOpen && !snoozeMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolbarMenusRef.current && !toolbarMenusRef.current.contains(e.target as Node)) {
        setMoreActionsOpen(false);
        setMoveMenuOpen(false);
        setLabelMenuOpen(false);
        setSnoozeMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [moreActionsOpen, moveMenuOpen, labelMenuOpen, snoozeMenuOpen]);

  const moveWithUndo = async (msg: MessageItem, targetFolder: string, label: string) => {
    const previousFolder = msg.folder;
    if (previousFolder === targetFolder) return;
    setMoveMenuOpen(false);
    setSnoozeMenuOpen(false);
    setMoreActionsOpen(false);
    await updateMessage(msg.id, { folder: targetFolder });
    if (undoActionTimerRef.current) clearTimeout(undoActionTimerRef.current);
    setUndoAction({ messageId: msg.id, previousFolder, label });
    undoActionTimerRef.current = setTimeout(() => {
      setUndoAction(null);
    }, 7000);
  };

  const handleUndoAction = async () => {
    if (!undoAction) return;
    if (undoActionTimerRef.current) clearTimeout(undoActionTimerRef.current);
    const { messageId, previousFolder } = undoAction;
    setUndoAction(null);
    await updateMessage(messageId, { folder: previousFolder });
    showActionToast("Ação desfeita.");
  };

  const handleToggleMessageLabel = async (msg: MessageItem, labelName: string) => {
    const current = msg.labels || [];
    const exists = current.includes(labelName);
    const next = exists ? current.filter((l) => l !== labelName) : [...current, labelName];
    await updateMessage(msg.id, { labels: next });
    showActionToast(
      exists ? `Etiqueta "${labelName}" removida.` : `Etiqueta "${labelName}" aplicada.`
    );
  };

  const openRuleModal = (msg: MessageItem) => {
    setMoreActionsOpen(false);
    setRuleName(`Regra: ${msg.fromName || msg.fromEmail}`);
    setRuleMatchFrom(msg.fromEmail);
    setRuleAction("archive");
    setRuleModalOpen(true);
  };

  const handleSaveQuickRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !ruleMatchFrom.trim()) return;
    setSavingRule(true);
    try {
      const res = await fetch("/api/v1/filters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mailboxEmail: activeMailbox || selectedMessage?.mailbox,
          name: ruleName.trim(),
          matchFrom: ruleMatchFrom.trim(),
          actionArchive: ruleAction === "archive",
          actionMarkRead: ruleAction === "markRead",
          actionStar: ruleAction === "star",
          actionDelete: ruleAction === "delete",
        }),
      });
      if (res.ok) {
        setRuleModalOpen(false);
        showActionToast(`Regra criada para ${ruleMatchFrom.trim()}.`);
      } else {
        showActionToast("Não foi possível criar a regra.");
      }
    } finally {
      setSavingRule(false);
    }
  };

  const openReplyAll = (msg: MessageItem) => {
    const others = (msg.toEmail || "")
      .split(",")
      .map((s) => s.trim())
      .filter(
        (s) =>
          s &&
          s.toLowerCase() !== activeMailbox.toLowerCase() &&
          s.toLowerCase() !== msg.fromEmail.toLowerCase()
      );
    setComposeTo(msg.fromEmail);
    setComposeCc(others.join(", "));
    setShowCc(others.length > 0);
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

  const handleReportPhishing = async (msg: MessageItem) => {
    setMoreActionsOpen(false);
    await updateMessage(msg.id, { folder: "spam" });
    showActionToast(`Mensagem de ${msg.fromEmail} denunciada como phishing e movida para Spam.`);
  };

  const handleBlockSender = async (msg: MessageItem) => {
    setMoreActionsOpen(false);
    try {
      await fetch("/api/v1/filters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mailboxEmail: activeMailbox || msg.mailbox,
          name: `Bloqueado: ${msg.fromEmail}`,
          matchFrom: msg.fromEmail,
          actionDelete: true,
        }),
      });
    } catch {
      // mesmo se o filtro falhar, move esta mensagem para Spam
    }
    await updateMessage(msg.id, { folder: "spam" });
    showActionToast(`Remetente ${msg.fromEmail} bloqueado e movido para Spam.`);
  };

  const handlePrintMessage = (msg: MessageItem) => {
    setMoreActionsOpen(false);
    const win = window.open("", "_blank", "width=820,height=700");
    if (!win) {
      showActionToast("Pop-up bloqueado pelo navegador. Permita pop-ups para imprimir.");
      return;
    }
    const safeSubject = msg.subject.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const safeFrom = `${msg.fromName} &lt;${msg.fromEmail}&gt;`;
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${safeSubject}</title>
      <style>body{font-family:Inter,Arial,sans-serif;color:#0f172a;padding:32px;max-width:780px;margin:0 auto}
      .hdr{border-bottom:1px solid #cbd5e1;padding-bottom:16px;margin-bottom:24px}
      h1{font-size:20px;margin:0 0 8px}p.meta{margin:2px 0;font-size:12px;color:#475569}</style></head>
      <body><div class="hdr"><h1>${safeSubject}</h1>
      <p class="meta"><strong>De:</strong> ${safeFrom}</p>
      <p class="meta"><strong>Para:</strong> ${msg.toEmail}</p>
      <p class="meta"><strong>Data:</strong> ${msg.receivedAt}</p></div>
      <div>${msg.htmlBody}</div></body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleDownloadEml = (msg: MessageItem) => {
    setMoreActionsOpen(false);
    const dateHdr = new Date(msg.receivedAt).toUTCString();
    const eml = [
      `From: "${msg.fromName.replace(/"/g, "")}" <${msg.fromEmail}>`,
      `To: ${msg.toEmail}`,
      `Subject: ${msg.subject}`,
      `Date: ${dateHdr}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/html; charset="UTF-8"`,
      ``,
      msg.htmlBody,
    ].join("\r\n");
    const blob = new Blob([eml], { type: "message/rfc822;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = msg.subject.replace(/[^a-zA-Z0-9-_]+/g, "_").slice(0, 48) || "email";
    a.href = url;
    a.download = `${safeName}.eml`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showActionToast(`Arquivo ${safeName}.eml baixado.`);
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
        <div className="flex items-center gap-2">
          {isAdmin ? (
            (() => {
              const availableDomains = Array.from(
                new Set(
                  mailboxes
                    .map((m) => m.domainName || m.email.split("@")[1])
                    .filter(Boolean)
                )
              );
              const cascadedMailboxes =
                selectedDomainFilter === "all"
                  ? mailboxes
                  : mailboxes.filter(
                      (m) => (m.domainName || m.email.split("@")[1]) === selectedDomainFilter
                    );
              return (
                <div className="flex items-center gap-1.5">
                  {availableDomains.length > 1 && (
                    <div className="relative flex items-center">
                      <select
                        value={selectedDomainFilter}
                        onChange={(e) => {
                          const nextDom = e.target.value;
                          setSelectedDomainFilter(nextDom);
                          const list =
                            nextDom === "all"
                              ? mailboxes
                              : mailboxes.filter(
                                  (m) => (m.domainName || m.email.split("@")[1]) === nextDom
                                );
                          if (list.length > 0 && !list.some((m) => m.email === activeMailbox)) {
                            setActiveMailbox(list[0].email);
                          }
                        }}
                        title="Filtrar por domínio"
                        className="appearance-none bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded-lg pl-2.5 pr-7 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 outline-none focus:border-[#2563EB] cursor-pointer"
                      >
                        <option value="all">Todos domínios</option>
                        {availableDomains.map((dom) => (
                          <option key={dom} value={dom}>
                            {dom}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 text-[#64748B] absolute right-2 pointer-events-none" />
                    </div>
                  )}
                  <div className="relative flex items-center">
                    <select
                      value={activeMailbox}
                      onChange={(e) => setActiveMailbox(e.target.value)}
                      className="appearance-none bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded-lg pl-3 pr-8 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-100 outline-none focus:border-[#2563EB] cursor-pointer"
                    >
                      {cascadedMailboxes.length > 0 ? (
                        cascadedMailboxes.map((m) => (
                          <option key={m.id} value={m.email}>
                            {m.email}
                          </option>
                        ))
                      ) : (
                        <option value="admin@gestaocomercial360.com.br">
                          admin@gestaocomercial360.com.br
                        </option>
                      )}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 pointer-events-none" />
                  </div>
                </div>
              );
            })()
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100">
              {activeMailbox}
            </span>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Configurações do Webmail (Densidade, Desfazer Envio, Assinatura, Filtros, Templates)"
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700 transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      }
    >
      {/* Banner estilo Gmail quando Auto-Resposta de Férias estiver ativa */}
      {prefs.autoReplyEnabled && (
        <div className="px-5 py-2 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
          <span>
            🌴 <strong>Resposta Automática de Férias ativa:</strong> &ldquo;{prefs.autoReplySubject}&rdquo;
          </span>
          <button
            type="button"
            onClick={async () => {
              const next = { ...prefs, autoReplyEnabled: false };
              setPrefs(next);
              await fetch("/api/v1/preferences", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...next, mailboxEmail: activeMailbox }),
              });
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold cursor-pointer"
          >
            Encerrar agora
          </button>
        </div>
      )}
      <div className="flex-1 flex h-[calc(100vh-3.5rem)] overflow-hidden">
        {/* Coluna 1: Sidebar de Navegação (220px) */}
        <aside className="w-[220px] shrink-0 bg-white dark:bg-[#0F172A] border-r border-[#E2E8F0] dark:border-slate-800 flex flex-col justify-between p-3 overflow-y-auto">
          <div className="space-y-4">
            <button
              onClick={() => {
                setComposeOpen(true);
                setComposeMinimized(false);
                setComposeError(null);
                if (prefs.signatureEnabled && prefs.signatureHtml && !composeBody) {
                  const sig = `<br/><br/><div style="color:#64748B;font-size:12px;">${prefs.signatureHtml}</div>`;
                  setComposeBody(sig);
                  setTimeout(() => {
                    if (editorRef.current) editorRef.current.innerHTML = sig;
                  }, 30);
                }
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
            {(() => {
              const currentMbx = mailboxes.find(
                (m) => m.email.toLowerCase() === activeMailbox.toLowerCase()
              );
              const quotaMb = currentMbx?.quotaMb || 1024;
              const usedMb = currentMbx?.usedMb || 0;
              const pct = Math.min(100, Math.round((usedMb / Math.max(1, quotaMb)) * 100));
              const barColor =
                pct >= 90 ? "bg-red-500" : pct >= 75 ? "bg-amber-500" : "bg-[#2563EB]";
              return (
                <div className="px-1">
                  <div className="flex justify-between text-[11px] text-[#64748B] mb-1">
                    <span>Armazenamento</span>
                    <span className="font-medium">
                      {formatStorageMb(usedMb)} / {formatStorageMb(quotaMb)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${barColor} rounded-full transition-all duration-300`}
                      style={{ width: `${Math.max(pct, usedMb > 0 ? 3 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })()}
            <div className="flex items-center justify-between px-1 text-[11px] text-[#64748B]">
              <span>{isAdmin ? "Stalwart JMAP" : "Webmail Seguro"}</span>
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
                    className={`group cursor-pointer transition-colors relative ${
                      prefs.density === "compact"
                        ? "px-3 py-2"
                        : prefs.density === "comfortable"
                        ? "p-4"
                        : "p-3.5"
                    } ${
                      isSelected
                        ? "bg-[#EFF6FF]/70 dark:bg-blue-950/30"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    }`}
                  >
                    {prefs.hoverActions && (
                      <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute right-2 top-2 z-10 flex items-center gap-0.5 bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 rounded-lg p-0.5 shadow-sm">
                        <button
                          type="button"
                          title="Arquivar"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateMessage(msg.id, { folder: "archived" });
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-blue-600 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Excluir"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateMessage(msg.id, { folder: "trash" });
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={msg.unread ? "Marcar como lido" : "Marcar como não lido"}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateMessage(msg.id, { unread: !msg.unread });
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-blue-600 cursor-pointer"
                        >
                          <MailOpen className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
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
                            className={`text-sm truncate flex items-center gap-1.5 ${
                              msg.unread
                                ? "font-bold text-[#0F172A] dark:text-white"
                                : "font-medium text-[#334155] dark:text-slate-300"
                            }`}
                          >
                            <span className="truncate">{msg.fromName}</span>
                            {prefs.groupByConversation &&
                              (() => {
                                const key = normalizeThreadSubject(msg.subject) || msg.id;
                                const count = threadCounts[key] || 1;
                                return count > 1 ? (
                                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] dark:bg-blue-500/20 text-[#2563EB] dark:text-blue-300 shrink-0">
                                    {count}
                                  </span>
                                ) : null;
                              })()}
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
                        {prefs.density !== "compact" && (
                          <p className="text-xs text-[#64748B] dark:text-slate-500 truncate mt-1">
                            {msg.preview}
                          </p>
                        )}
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
                    onClick={() => openReplyAll(selectedMessage)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#475569] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ReplyAll className="w-3.5 h-3.5" />
                    Responder a todos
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
                  <span className="h-4 w-px bg-[#E2E8F0] dark:bg-slate-700 mx-0.5" />
                  <div className="flex items-center gap-0.5" ref={toolbarMenusRef}>
                    <button
                      onClick={() => moveWithUndo(selectedMessage, "archived", "Mensagem arquivada")}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Arquivar"
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => moveWithUndo(selectedMessage, "spam", "Movida para Spam")}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Marcar como Spam"
                    >
                      <AlertOctagon className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => moveWithUndo(selectedMessage, "trash", "Movida para a Lixeira")}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => updateMessage(selectedMessage.id, { unread: !selectedMessage.unread })}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title={selectedMessage.unread ? "Marcar como lido" : "Marcar como não lido"}
                    >
                      <MailOpen className="w-4 h-4" />
                    </button>

                    {/* Adiar (Snooze) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSnoozeMenuOpen((v) => !v);
                          setLabelMenuOpen(false);
                          setMoveMenuOpen(false);
                          setMoreActionsOpen(false);
                        }}
                        className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Adiar (Snooze)"
                      >
                        <Clock className="w-4 h-4" />
                      </button>
                      {snoozeMenuOpen && (
                        <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs">
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                            Adiar mensagem
                          </p>
                          {[
                            { label: "Mais tarde hoje (+3h)", desc: "Hoje" },
                            { label: "Amanhã às 09:00", desc: "Amanhã" },
                            { label: "Próxima segunda às 09:00", desc: "Próx. semana" },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                moveWithUndo(selectedMessage, "snoozed", `Adiada (${preset.desc})`)
                              }
                              className="w-full px-3 py-2 flex items-center justify-between text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <span>{preset.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Categorizar (Etiquetas) */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setLabelMenuOpen((v) => !v);
                          setMoveMenuOpen(false);
                          setSnoozeMenuOpen(false);
                          setMoreActionsOpen(false);
                        }}
                        className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Categorizar (Etiquetas)"
                      >
                        <Tag className="w-4 h-4" />
                      </button>
                      {labelMenuOpen && (
                        <div className="absolute left-0 top-full mt-1 w-52 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs">
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                            Aplicar etiqueta
                          </p>
                          {labels.length === 0 ? (
                            <p className="px-3 py-2 text-[#64748B]">Nenhuma etiqueta criada.</p>
                          ) : (
                            labels.map((lb) => {
                              const applied = (selectedMessage.labels || []).includes(lb.name);
                              return (
                                <button
                                  key={lb.id}
                                  type="button"
                                  onClick={() => handleToggleMessageLabel(selectedMessage, lb.name)}
                                  className="w-full px-3 py-2 flex items-center justify-between text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                                >
                                  <span className="flex items-center gap-2">
                                    <span
                                      className="w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{ backgroundColor: lb.color }}
                                    />
                                    {lb.name}
                                  </span>
                                  {applied && <CheckCheck className="w-3.5 h-3.5 text-[#2563EB]" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    {/* Mover para... */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setMoveMenuOpen((v) => !v);
                          setLabelMenuOpen(false);
                          setSnoozeMenuOpen(false);
                          setMoreActionsOpen(false);
                        }}
                        className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Mover para..."
                      >
                        <FolderInput className="w-4 h-4" />
                      </button>
                      {moveMenuOpen && (
                        <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs">
                          <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                            Mover para
                          </p>
                          {[
                            { id: "inbox", label: "Entrada" },
                            { id: "archived", label: "Arquivados" },
                            { id: "snoozed", label: "Adiados" },
                            { id: "spam", label: "Spam" },
                            { id: "trash", label: "Lixeira" },
                          ].map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() =>
                                moveWithUndo(selectedMessage, f.id, `Movida para ${f.label}`)
                              }
                              className={`w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer ${
                                selectedMessage.folder === f.id
                                  ? "text-[#2563EB] font-semibold"
                                  : "text-[#334155] dark:text-slate-200"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="relative" ref={moreActionsRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen((v) => !v);
                        setMoveMenuOpen(false);
                        setLabelMenuOpen(false);
                        setSnoozeMenuOpen(false);
                      }}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      title="Mais ações"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {moreActionsOpen && (
                      <div className="absolute left-0 top-full mt-1 w-56 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-xl shadow-2xl py-1.5 z-40 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            updateMessage(selectedMessage.id, { folder: "trash" });
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            updateMessage(selectedMessage.id, { unread: !selectedMessage.unread });
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <MailOpen className="w-3.5 h-3.5 text-[#64748B]" />
                          {selectedMessage.unread ? "Marcar como lido" : "Marcar como não lido"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            updateMessage(selectedMessage.id, { starred: !selectedMessage.starred });
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Flag className={`w-3.5 h-3.5 ${selectedMessage.starred ? "text-amber-400 fill-amber-400" : "text-amber-500"}`} />
                          {selectedMessage.starred ? "Remover sinalizador" : "Sinalizar (Estrela)"}
                        </button>
                        <div className="my-1 border-t border-[#E2E8F0] dark:border-white/[0.08]" />
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            updateMessage(selectedMessage.id, { folder: "spam" });
                            showActionToast("Mensagem marcada como Spam.");
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <AlertOctagon className="w-3.5 h-3.5 text-amber-500" />
                          Relatar lixo eletrônico
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportPhishing(selectedMessage)}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                          Relatar como phishing
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBlockSender(selectedMessage)}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Bloquear remetente
                        </button>
                        <button
                          type="button"
                          onClick={() => openRuleModal(selectedMessage)}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Filter className="w-3.5 h-3.5 text-[#2563EB]" />
                          Criar regra deste remetente
                        </button>
                        <div className="my-1 border-t border-[#E2E8F0] dark:border-white/[0.08]" />
                        <button
                          type="button"
                          onClick={() => handlePrintMessage(selectedMessage)}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#64748B]" />
                          Imprimir
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            setSourceModalOpen(true);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Code2 className="w-3.5 h-3.5 text-[#2563EB]" />
                          Exibir cabeçalhos / fonte
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadEml(selectedMessage)}
                          className="w-full px-3 py-2 flex items-center gap-2.5 text-[#334155] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                          Salvar como (.eml)
                        </button>
                      </div>
                    )}
                  </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="max-w-3xl w-full mx-auto bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-slate-800 rounded-2xl shadow-xs p-6 space-y-6 overflow-hidden">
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

                  {/* Selo de Privacidade & Proteção Anti-Phishing */}
                  {(() => {
                    const risk = detectPhishingRisk(selectedMessage);
                    if (risk) {
                      return (
                        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                          <div>
                            <p className="font-bold">Alerta Anti-Phishing</p>
                            <p className="mt-0.5 opacity-90">{risk}</p>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="px-3.5 py-2 rounded-xl bg-emerald-500/[0.07] border border-emerald-500/20 flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          Privacidade protegida (TLS) • Sem rastreamento publicitário
                        </span>
                        <span className="text-[10px] opacity-75">Anti-Phishing OK</span>
                      </div>
                    );
                  })()}

                  <EmailBodyViewer html={selectedMessage.htmlBody} />

                  {/* Reações com Emojis (persistidas no PostgreSQL) */}
                  <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center flex-wrap gap-2">
                    {Object.entries(selectedMessage.reactions || {})
                      .filter(([, count]) => count > 0)
                      .map(([emoji, count]) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            const next = { ...(selectedMessage.reactions || {}) };
                            next[emoji] = (next[emoji] || 0) + 1;
                            updateMessage(selectedMessage.id, { reactions: next });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-[#EFF6FF] dark:hover:bg-blue-950/60 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer transition-colors"
                        >
                          <span>{emoji}</span>
                          <span className="text-[11px] text-[#64748B] dark:text-slate-300">{count}</span>
                        </button>
                      ))}

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setReactionBarOpen((v) => !v)}
                        title="Reagir com emoji"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border border-dashed border-slate-300 dark:border-slate-700 text-[#64748B] hover:text-[#2563EB] hover:border-[#2563EB] cursor-pointer transition-colors"
                      >
                        <Smile className="w-3.5 h-3.5" />
                        Reagir
                      </button>
                      {reactionBarOpen && (
                        <div className="absolute left-0 bottom-9 z-20 flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white dark:bg-[#18181C] border border-slate-200 dark:border-white/10 shadow-xl">
                          {QUICK_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                const next = { ...(selectedMessage.reactions || {}) };
                                next[emoji] = (next[emoji] || 0) + 1;
                                updateMessage(selectedMessage.id, { reactions: next });
                                setReactionBarOpen(false);
                              }}
                              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-base transition-transform hover:scale-125 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedMessage.attachments && selectedMessage.attachments.length > 0 && (
                    <div className="pt-4 border-t border-[#E2E8F0] dark:border-slate-800">
                      <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" />
                        Anexos ({selectedMessage.attachments.length})
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        {selectedMessage.attachments.map((att, idx) => {
                          const canDownload = Boolean(att.blobId && att.accountId);
                          const downloadUrl = canDownload
                            ? `/api/v1/attachments?accountId=${encodeURIComponent(
                                att.accountId!
                              )}&blobId=${encodeURIComponent(
                                att.blobId!
                              )}&name=${encodeURIComponent(att.name)}&type=${encodeURIComponent(
                                att.type || "application/octet-stream"
                              )}&mailbox=${encodeURIComponent(selectedMessage.mailbox)}`
                            : undefined;
                          return canDownload ? (
                            <a
                              key={`${att.name}-${idx}`}
                              href={downloadUrl}
                              download={att.name}
                              target="_blank"
                              rel="noreferrer"
                              className="group flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-[#2563EB] transition-colors cursor-pointer"
                            >
                              <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-[#0F172A] dark:text-slate-100">
                                  {att.name}
                                </p>
                                <p className="text-[10px] text-[#64748B]">{att.size}</p>
                              </div>
                              <Download className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#2563EB] ml-1 shrink-0" />
                            </a>
                          ) : (
                            <div
                              key={`${att.name}-${idx}`}
                              title="Anexo indisponível para download direto"
                              className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 opacity-75"
                            >
                              <FileText className="w-4 h-4 text-[#64748B] shrink-0" />
                              <div>
                                <p className="text-xs font-medium text-[#0F172A] dark:text-slate-100">
                                  {att.name}
                                </p>
                                <p className="text-[10px] text-[#64748B]">{att.size}</p>
                              </div>
                            </div>
                          );
                        })}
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

      {/* Compositor Flutuante (Bottom-Right Modal ou Tela Cheia) */}
      {composeOpen && (
        <div
          className={`fixed z-50 bg-white dark:bg-[#111114] shadow-2xl border border-[#E2E8F0] dark:border-[#232327] overflow-hidden transition-all ${
            composeFullScreen
              ? "inset-6 rounded-2xl flex flex-col"
              : `bottom-0 right-6 w-[580px] max-w-[calc(100vw-2rem)] rounded-t-2xl ${
                  composeMinimized ? "h-12" : "h-[540px] flex flex-col"
                }`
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
                onClick={() => {
                  setComposeMinimized(false);
                  setComposeFullScreen((v) => !v);
                }}
                title={composeFullScreen ? "Sair da tela cheia" : "Tela cheia"}
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposeFullScreen(false);
                  setComposeMinimized(!composeMinimized);
                }}
                title={composeMinimized ? "Expandir" : "Minimizar"}
                className="p-1.5 hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposeFullScreen(false);
                  setComposeOpen(false);
                }}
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
                  style={{ fontFamily: `${prefs.defaultFont || "Inter"}, Arial, sans-serif` }}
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

              {/* Menu Popover de Templates */}
              {templateMenuOpen && (
                <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-slate-50 dark:bg-[#18181C] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Templates de Resposta Rápida
                    </span>
                    <button
                      type="button"
                      onClick={() => setTemplateMenuOpen(false)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {templates.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {templates.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (t.subject) setComposeSubject(t.subject);
                            setComposeBody(t.htmlBody);
                            if (editorRef.current) editorRef.current.innerHTML = t.htmlBody;
                            setTemplateMenuOpen(false);
                          }}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-white/[0.07] border border-slate-200 dark:border-white/10 hover:border-[#2563EB] text-slate-700 dark:text-zinc-200 cursor-pointer"
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400">Nenhum template salvo ainda.</p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={savingTemplateName}
                      onChange={(e) => setSavingTemplateName(e.target.value)}
                      placeholder="Salvar rascunho atual como template..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-900 dark:text-white outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCurrentAsTemplate}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              )}

              {/* Popover Assistente de Escrita com IA (Groq -> Gemini) */}
              {aiComposeOpen && (
                <div className="px-4 py-2.5 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-violet-50/70 dark:bg-violet-950/20 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-500 shrink-0" />
                  <input
                    type="text"
                    value={aiInstruction}
                    onChange={(e) => setAiInstruction(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAiCompose();
                      }
                    }}
                    placeholder="Ex: Escreva um e-mail confirmando o ingresso ou melhore o texto atual..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg text-xs border border-violet-300 dark:border-violet-500/30 bg-white dark:bg-white/[0.05] text-[#0F172A] dark:text-white outline-none focus:border-violet-500"
                  />
                  <button
                    type="button"
                    disabled={aiComposing}
                    onClick={handleAiCompose}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-700 text-white cursor-pointer disabled:opacity-50"
                  >
                    {aiComposing ? "Gerando..." : "Gerar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiComposeOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Seletor de Emojis no Compositor */}
              {emojiPickerOpen && (
                <div className="px-4 py-2 border-t border-[#E2E8F0] dark:border-white/[0.08] bg-slate-50 dark:bg-[#18181C] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 flex-wrap">
                    {["💖", "👍", "🔥", "😄", "🙌", "😊", "🎉", "🚀", "✅", "⚡", "🎟️", "🙏", "👏", "💡"].map((em) => (
                      <button
                        key={em}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          applyFormat("insertText", em);
                          setEmojiPickerOpen(false);
                        }}
                        className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 text-base flex items-center justify-center cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmojiPickerOpen(false)}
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
                  <button
                    type="button"
                    title="Templates de resposta rápida"
                    onClick={() => setTemplateMenuOpen((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      templateMenuOpen
                        ? "bg-blue-500/15 text-[#2563EB]"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-[#2563EB]"
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Escrever ou melhorar com IA (Groq / Gemini)"
                    onClick={() => setAiComposeOpen((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      aiComposeOpen
                        ? "bg-violet-500/20 text-violet-500"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-violet-500"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Inserir emoji"
                    onClick={() => setEmojiPickerOpen((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      emojiPickerOpen
                        ? "bg-amber-500/15 text-amber-500"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-amber-500"
                    }`}
                  >
                    <Smile className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={
                      composeConfidential
                        ? "Modo Confidencial ATIVO"
                        : "Ativar Modo Confidencial"
                    }
                    onClick={() => setComposeConfidential((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      composeConfidential
                        ? "bg-amber-500/15 text-amber-500"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-amber-500"
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={
                      composeReadReceipt
                        ? "Confirmação de leitura ATIVA"
                        : "Solicitar confirmação de leitura"
                    }
                    onClick={() => setComposeReadReceipt((v) => !v)}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      composeReadReceipt
                        ? "bg-emerald-500/15 text-emerald-500"
                        : "hover:bg-slate-200 dark:hover:bg-white/10 hover:text-emerald-500"
                    }`}
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                  </button>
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
      {/* Toast Desfazer Envio (Undo Send) */}
      {pendingUndoSend && (
        <div className="fixed bottom-5 left-5 z-50 bg-[#111827] text-white border border-white/10 rounded-2xl shadow-2xl px-4 py-3 flex items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse" />
            <span>
              Enviando para <strong>{pendingUndoSend.to}</strong> em{" "}
              <strong className="font-mono text-[#38BDF8]">{pendingUndoSend.secondsLeft}s</strong>...
            </span>
          </div>
          <button
            type="button"
            onClick={handleCancelUndoSend}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#09090B] font-bold cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Desfazer
          </button>
        </div>
      )}

      {/* Modal Exibir Cabeçalhos / Código-fonte */}
      {sourceModalOpen && selectedMessage && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Cabeçalhos e Código-fonte da Mensagem
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSourceModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-black/30 border border-[#E2E8F0] dark:border-white/10 p-3 font-mono space-y-1 text-[#334155] dark:text-slate-300">
                <p><strong>ID:</strong> {selectedMessage.id}</p>
                <p><strong>From:</strong> {selectedMessage.fromName} &lt;{selectedMessage.fromEmail}&gt;</p>
                <p><strong>To:</strong> {selectedMessage.toEmail}</p>
                <p><strong>Subject:</strong> {selectedMessage.subject}</p>
                <p><strong>Date:</strong> {selectedMessage.receivedAt}</p>
                <p><strong>Folder:</strong> {selectedMessage.folder}</p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-[#475569] dark:text-slate-300">Corpo HTML bruto</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(selectedMessage.htmlBody);
                      showActionToast("HTML bruto copiado.");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/20 text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copiar
                  </button>
                </div>
                <pre className="p-3 rounded-xl bg-[#0B1120] text-slate-200 font-mono text-[11px] whitespace-pre-wrap break-all max-h-72 overflow-y-auto border border-white/10">
                  {selectedMessage.htmlBody}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Criar Regra Rápida */}
      {ruleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveQuickRule}
            className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-white/10 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Criar regra automática
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Nome da regra
                </label>
                <input
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-black/30 text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Quando o remetente for
                </label>
                <input
                  required
                  value={ruleMatchFrom}
                  onChange={(e) => setRuleMatchFrom(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-black/30 text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Executar ação
                </label>
                <select
                  value={ruleAction}
                  onChange={(e) =>
                    setRuleAction(e.target.value as "archive" | "markRead" | "star" | "delete")
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-white outline-none focus:border-[#2563EB]"
                >
                  <option value="archive">Arquivar automaticamente</option>
                  <option value="markRead">Marcar como lido</option>
                  <option value="star">Marcar com estrela</option>
                  <option value="delete">Excluir / mover para Lixeira</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRuleModalOpen(false)}
                className="px-3.5 py-2 rounded-xl font-semibold text-[#64748B] hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingRule}
                className="px-4 py-2 rounded-xl font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
              >
                {savingRule ? "Salvando..." : "Salvar Regra"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Desfazer Ação (Arquivar / Mover / Excluir / Spam / Adiar) */}
      {undoAction && (
        <div className="fixed bottom-5 left-5 z-50 bg-[#111827] text-white border border-white/10 rounded-xl shadow-2xl px-4 py-2.5 flex items-center gap-4 text-xs">
          <span>{undoAction.label}.</span>
          <button
            type="button"
            onClick={handleUndoAction}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#09090B] font-bold cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Desfazer
          </button>
        </div>
      )}

      {/* Toast de feedback de ações */}
      {actionToast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#111827] text-white border border-white/10 rounded-xl shadow-2xl px-4 py-2.5 text-xs font-medium flex items-center gap-2">
          <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {/* Drawer de Configurações Rápidas + Modal Completo */}
      <WebmailSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        mailboxEmail={activeMailbox}
        prefs={prefs}
        onPrefsChange={setPrefs}
        labels={labels}
        templates={templates}
        onTemplatesReload={() => loadTemplates(activeMailbox)}
        storageInfo={{
          usedMb: activeMbxInfo?.usedMb ?? 0,
          quotaMb: activeMbxInfo?.quotaMb ?? 1024,
          messageCount: messages.length,
          folderCounts,
        }}
      />
    </AppShell>
  );
}
