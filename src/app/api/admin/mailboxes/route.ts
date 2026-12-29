import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { syncMailboxToStalwart, updateMailboxInStalwart } from "@/lib/stalwart";
import { recordAuditLog } from "@/lib/audit";

export async function GET() {
  try {
    const dbMailboxes = await prisma.mailbox.findMany({
      include: { domain: true },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({
      mailboxes: dbMailboxes.map((m) => ({
        id: m.id,
        email: m.email,
        displayName: m.displayName,
        type: m.type,
        role: m.role,
        status: m.status,
        quotaMb: m.quotaMb,
        usedMb: m.usedMb,
        mustChangePassword: m.mustChangePassword,
        domainName: m.domain.name,
        isInternal: Boolean((m.domain as { isInternal?: boolean }).isInternal),
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch {
    return NextResponse.json({ mailboxes: getStore().mailboxes });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { email, displayName, type, role, password, quotaMb, mustChangePassword } = body;

  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail.includes("@")) {
    return NextResponse.json({ error: "E-mail inválido" }, { status: 400 });
  }

  const domainName = cleanEmail.split("@")[1];
  const parsedQuota = Number(quotaMb) || 5120;
  const rawPass = password ? String(password) : "";

  const stalwart = await syncMailboxToStalwart({
    email: cleanEmail,
    displayName: displayName || cleanEmail.split("@")[0],
    password: rawPass || undefined,
    quotaMb: parsedQuota,
  });

  try {
    let dom = await prisma.domain.findUnique({ where: { name: domainName } });
    if (!dom) {
      dom = await prisma.domain.create({
        data: { name: domainName, status: "ACTIVE" },
      });
    }
    const created = await prisma.mailbox.create({
      data: {
        email: cleanEmail,
        displayName: displayName || cleanEmail.split("@")[0],
        type: type === "SHARED" ? "SHARED" : "PERSONAL",
        role: ["SYSTEM", "USER", "PAYING_CLIENT", "AURION", "OWNER", "TEAM_INBOX"].includes(role)
          ? role
          : "USER",
        status: "ACTIVE",
        quotaMb: parsedQuota,
        passwordHash: rawPass ? hashPassword(rawPass) : null,
        mustChangePassword: mustChangePassword !== false,
        domainId: dom.id,
      },
    });
    await recordAuditLog({
      action: "MAILBOX_CREATED",
      entity: "mailbox",
      target: cleanEmail,
      details: {
        displayName: created.displayName,
        type: created.type,
        role: created.role,
        quotaMb: parsedQuota,
        stalwartSynced: stalwart.synced,
      },
    });
    return NextResponse.json(
      {
        mailbox: {
          ...created,
          domainName,
          createdAt: created.createdAt.toISOString(),
        },
        stalwartSynced: stalwart.synced,
      },
      { status: 201 }
    );
  } catch {
    const store = getStore();
    if (store.mailboxes.some((m) => m.email === cleanEmail)) {
      return NextResponse.json({ error: "Caixa de entrada já existe" }, { status: 409 });
    }
    const newMailbox = {
      id: `mbx_${Date.now()}`,
      email: cleanEmail,
      displayName: displayName || cleanEmail.split("@")[0],
      type: (type === "SHARED" ? "SHARED" : "PERSONAL") as "PERSONAL" | "SHARED",
      role: (["SYSTEM", "USER", "PAYING_CLIENT", "AURION", "OWNER", "TEAM_INBOX"].includes(role)
        ? role
        : "USER") as "SYSTEM" | "USER" | "PAYING_CLIENT" | "AURION",
      status: "ACTIVE" as const,
      quotaMb: parsedQuota,
      usedMb: 0,
      mustChangePassword: mustChangePassword !== false,
      domainName,
      createdAt: new Date().toISOString(),
    };
    store.mailboxes.unshift(newMailbox);
    await recordAuditLog({
      action: "MAILBOX_CREATED",
      entity: "mailbox",
      target: cleanEmail,
      details: {
        displayName: newMailbox.displayName,
        type: newMailbox.type,
        role: newMailbox.role,
        quotaMb: parsedQuota,
        stalwartSynced: stalwart.synced,
      },
    });
    return NextResponse.json({ mailbox: newMailbox, stalwartSynced: stalwart.synced }, { status: 201 });
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json();
  const { id, displayName, type, role, status, quotaMb, newPassword, mustChangePassword } = body;

  if (!id) {
    return NextResponse.json({ error: "ID da caixa obrigatório" }, { status: 400 });
  }

  try {
    const existing = await prisma.mailbox.findUnique({
      where: { id },
      include: { domain: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Caixa não encontrada" }, { status: 404 });
    }

    const parsedQuota = quotaMb ? Number(quotaMb) : existing.quotaMb;
    const cleanPass = newPassword ? String(newPassword).trim() : undefined;

    const stalwart = await updateMailboxInStalwart({
      email: existing.email,
      displayName: displayName || existing.displayName,
      quotaMb: parsedQuota,
      password: cleanPass,
    });

    const updated = await prisma.mailbox.update({
      where: { id },
      data: {
        displayName: displayName || existing.displayName,
        type: type === "SHARED" ? "SHARED" : type === "PERSONAL" ? "PERSONAL" : existing.type,
        role: ["SYSTEM", "USER", "PAYING_CLIENT", "AURION", "OWNER", "TEAM_INBOX"].includes(role)
          ? role
          : existing.role,
        status: status === "SUSPENDED" ? "SUSPENDED" : status === "ACTIVE" ? "ACTIVE" : existing.status,
        quotaMb: parsedQuota,
        ...(cleanPass
          ? {
              passwordHash: hashPassword(cleanPass),
              mustChangePassword: mustChangePassword !== false,
            }
          : typeof mustChangePassword === "boolean"
          ? { mustChangePassword }
          : {}),
      },
    });

    await recordAuditLog({
      action: cleanPass ? "MAILBOX_PASSWORD_RESET" : "MAILBOX_UPDATED",
      entity: "mailbox",
      target: existing.email,
      details: {
        displayName: updated.displayName,
        role: updated.role,
        status: updated.status,
        quotaMb: updated.quotaMb,
        passwordChanged: Boolean(cleanPass),
        stalwartSynced: stalwart.synced,
      },
    });

    return NextResponse.json({
      mailbox: {
        ...updated,
        domainName: existing.domain.name,
        createdAt: updated.createdAt.toISOString(),
      },
      stalwartSynced: stalwart.synced,
    });
  } catch {
    const store = getStore();
    const mbx = store.mailboxes.find((m) => m.id === id);
    if (!mbx) {
      return NextResponse.json({ error: "Caixa não encontrada" }, { status: 404 });
    }
    if (displayName) mbx.displayName = displayName;
    if (type === "SHARED" || type === "PERSONAL") mbx.type = type;
    if (["SYSTEM", "USER", "PAYING_CLIENT", "AURION", "OWNER", "TEAM_INBOX"].includes(role)) {
      mbx.role = role;
    }
    if (status === "SUSPENDED" || status === "ACTIVE") mbx.status = status;
    if (quotaMb) mbx.quotaMb = Number(quotaMb);
    await recordAuditLog({
      action: newPassword ? "MAILBOX_PASSWORD_RESET" : "MAILBOX_UPDATED",
      entity: "mailbox",
      target: mbx.email,
      details: { displayName: mbx.displayName, role: mbx.role, status: mbx.status, quotaMb: mbx.quotaMb },
    });
    return NextResponse.json({ mailbox: mbx, stalwartSynced: false });
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id") || "";

  try {
    const deleted = await prisma.mailbox.delete({ where: { id } });
    await recordAuditLog({
      action: "MAILBOX_DELETED",
      entity: "mailbox",
      target: deleted.email,
      details: { id },
    });
    return NextResponse.json({ deleted: true });
  } catch {
    const store = getStore();
    const idx = store.mailboxes.findIndex((m) => m.id === id);
    if (idx === -1) {
      return NextResponse.json({ error: "Caixa não encontrada" }, { status: 404 });
    }
    const [removed] = store.mailboxes.splice(idx, 1);
    await recordAuditLog({
      action: "MAILBOX_DELETED",
      entity: "mailbox",
      target: removed?.email || id,
      details: { id },
    });
    return NextResponse.json({ deleted: true });
  }
}
