import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getStore } from "@/lib/store";

export async function GET() {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json({ authenticated: false, user: null, branding: null }, { status: 401 });
  }

  let branding: { brandName: string | null; logoUrl: string | null } | null = null;
  let mailboxQuota: { quotaMb: number; usedMb: number } | null = null;

  if (user.email.includes("@")) {
    try {
      const mbx = await prisma.mailbox.findUnique({
        where: { email: user.email.toLowerCase() },
        select: { quotaMb: true, usedMb: true },
      });
      if (mbx) {
        mailboxQuota = { quotaMb: mbx.quotaMb, usedMb: mbx.usedMb };
      }
    } catch {
      // ignora
    }
  }

  // Para clientes (USER), busca white-label do domínio do e-mail logado
  if (user.role === "USER" && user.email.includes("@")) {
    const domainName = user.email.split("@")[1].toLowerCase();
    try {
      const dom = await prisma.domain.findUnique({
        where: { name: domainName },
        select: { brandName: true, logoUrl: true },
      });
      if (dom && (dom.logoUrl || dom.brandName)) {
        branding = { brandName: dom.brandName, logoUrl: dom.logoUrl };
      }
    } catch {
      const dom = getStore().domains.find((d) => d.name.toLowerCase() === domainName);
      if (dom && (dom.logoUrl || dom.brandName)) {
        branding = { brandName: dom.brandName || null, logoUrl: dom.logoUrl || null };
      }
    }
  }

  return NextResponse.json({ authenticated: true, user, branding, mailboxQuota });
}
