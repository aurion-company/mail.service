import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export interface WebmailPreferences {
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

const DEFAULT_PREFS = (mailboxEmail: string): WebmailPreferences => ({
  mailboxEmail,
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
  groupByConversation: false,
  dateFormat: "DD/MM/YYYY",
  timeFormat: "24h",
  timezone: "America/Sao_Paulo",
  forwardEnabled: false,
  forwardTo: "",
});

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const mailbox = (searchParams.get("mailbox") || session.email || "").trim().toLowerCase();
  if (!mailbox) {
    return NextResponse.json({ preferences: DEFAULT_PREFS("") });
  }

  try {
    const pref = await prisma.mailboxPreference.findUnique({
      where: { mailboxEmail: mailbox },
    });
    if (!pref) {
      return NextResponse.json({ preferences: DEFAULT_PREFS(mailbox) });
    }
    return NextResponse.json({
      preferences: {
        mailboxEmail: pref.mailboxEmail,
        density: pref.density,
        inboxType: pref.inboxType,
        undoSendSeconds: pref.undoSendSeconds,
        hoverActions: pref.hoverActions,
        defaultFont: pref.defaultFont,
        signatureEnabled: pref.signatureEnabled,
        signatureHtml: pref.signatureHtml,
        autoReplyEnabled: pref.autoReplyEnabled,
        autoReplySubject: pref.autoReplySubject,
        autoReplyBody: pref.autoReplyBody,
        groupByConversation: pref.groupByConversation,
        dateFormat: pref.dateFormat,
        timeFormat: pref.timeFormat,
        timezone: pref.timezone,
        forwardEnabled: pref.forwardEnabled,
        forwardTo: pref.forwardTo,
      },
    });
  } catch {
    return NextResponse.json({ preferences: DEFAULT_PREFS(mailbox) });
  }
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const body = await req.json();
  const mailboxEmail = String(body.mailboxEmail || session.email || "").trim().toLowerCase();
  if (!mailboxEmail) {
    return NextResponse.json({ error: "Caixa obrigatória." }, { status: 400 });
  }

  const data = {
    density: ["default", "comfortable", "compact"].includes(body.density)
      ? body.density
      : "default",
    inboxType: ["default", "unread_first", "starred_first"].includes(body.inboxType)
      ? body.inboxType
      : "default",
    undoSendSeconds: [0, 5, 10, 20, 30].includes(Number(body.undoSendSeconds))
      ? Number(body.undoSendSeconds)
      : 10,
    hoverActions: body.hoverActions !== false,
    defaultFont: String(body.defaultFont || "Inter").slice(0, 40),
    signatureEnabled: Boolean(body.signatureEnabled),
    signatureHtml: String(body.signatureHtml || ""),
    autoReplyEnabled: Boolean(body.autoReplyEnabled),
    autoReplySubject: String(body.autoReplySubject || "Ausência Temporária").slice(0, 120),
    autoReplyBody: String(body.autoReplyBody || ""),
    groupByConversation: Boolean(body.groupByConversation),
    dateFormat: ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"].includes(body.dateFormat)
      ? body.dateFormat
      : "DD/MM/YYYY",
    timeFormat: ["24h", "12h"].includes(body.timeFormat) ? body.timeFormat : "24h",
    timezone: String(body.timezone || "America/Sao_Paulo").slice(0, 60),
    forwardEnabled: Boolean(body.forwardEnabled),
    forwardTo: String(body.forwardTo || "").trim().slice(0, 180),
  };

  try {
    const saved = await prisma.mailboxPreference.upsert({
      where: { mailboxEmail },
      update: data,
      create: { mailboxEmail, ...data },
    });

    await recordAuditLog({
      actor: session.email,
      action: "WEBMAIL_PREFS_UPDATED",
      entity: "mailbox",
      target: mailboxEmail,
      details: {
        density: saved.density,
        inboxType: saved.inboxType,
        undoSendSeconds: saved.undoSendSeconds,
        signatureEnabled: saved.signatureEnabled,
        autoReplyEnabled: saved.autoReplyEnabled,
      },
    });

    return NextResponse.json({ preferences: saved });
  } catch {
    return NextResponse.json({ preferences: { mailboxEmail, ...data } });
  }
}
