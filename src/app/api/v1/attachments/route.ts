import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { downloadStalwartJmapBlob } from "@/lib/stalwart";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const accountId = (searchParams.get("accountId") || "").trim();
  const blobId = (searchParams.get("blobId") || "").trim();
  const name = (searchParams.get("name") || "anexo").trim();
  const type = (searchParams.get("type") || "application/octet-stream").trim();
  const mailbox = (searchParams.get("mailbox") || "").trim().toLowerCase();
  const inline = searchParams.get("inline") === "1";

  if (!accountId || !blobId) {
    return NextResponse.json({ error: "Parâmetros accountId e blobId obrigatórios." }, { status: 400 });
  }

  if (mailbox) {
    if (session.role === "SUPER_ADMIN") {
      const domainName = mailbox.split("@")[1];
      if (domainName) {
        try {
          const [dom, mbx] = await Promise.all([
            prisma.domain.findUnique({ where: { name: domainName } }),
            prisma.mailbox.findUnique({ where: { email: mailbox }, select: { role: true } }),
          ]);
          const isInternal = Boolean((dom as { isInternal?: boolean } | null)?.isInternal);
          if (mbx?.role === "PAYING_CLIENT" && !isInternal) {
            return NextResponse.json({ error: "Sigilo do cliente pagante." }, { status: 403 });
          }
        } catch {
          // segue se schema estiver desatualizado
        }
      }
    } else {
      const allowed = (session.allowedMailboxes || []).map((e) => e.toLowerCase());
      if (!allowed.includes(mailbox)) {
        return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
      }
    }
  }

  const res = await downloadStalwartJmapBlob({ accountId, blobId, name, type });
  if (!res) {
    return NextResponse.json({ error: "Não foi possível baixar o anexo do Stalwart." }, { status: 502 });
  }

  const buffer = await res.arrayBuffer();
  const safeFile = name.replace(/["\r\n]/g, "_");
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": res.headers.get("content-type") || type || "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeFile}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}
