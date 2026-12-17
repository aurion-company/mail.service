import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const FALLBACK_BIMI_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg version="1.2" baseProfile="tiny-ps" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <title>AurionMail</title>
  <rect width="128" height="128" rx="24" fill="#0F172A"/>
  <path d="M64 26L100 100H82L74 82H54L46 100H28L64 26ZM64 52L58 68H70L64 52Z" fill="#FFFFFF"/>
</svg>`;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ domain: string }> }
) {
  const { domain } = await context.params;
  const cleanDomain = decodeURIComponent(domain || "").trim().toLowerCase();

  try {
    const dom = await prisma.domain.findUnique({ where: { name: cleanDomain } });
    if (dom?.logoUrl && dom.logoUrl.startsWith("data:image/svg+xml")) {
      const base64Part = dom.logoUrl.split(",")[1] || "";
      const decoded = Buffer.from(base64Part, "base64").toString("utf8");
      if (decoded.includes("<svg")) {
        return new NextResponse(decoded, {
          headers: {
            "Content-Type": "image/svg+xml",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }
    }
  } catch {
    // fallback SVG
  }

  return new NextResponse(FALLBACK_BIMI_SVG, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
