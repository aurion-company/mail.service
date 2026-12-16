import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "mailhub_session";

function parseRoleFromCookie(cookieValue: string | undefined): "SUPER_ADMIN" | "USER" | null {
  if (!cookieValue || !cookieValue.includes(".")) return null;
  try {
    const [payload] = cookieValue.split(".");
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(base64));
    if (json?.role === "SUPER_ADMIN" || json?.role === "USER") {
      return json.role;
    }
    return null;
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // Permite acesso livre à tela de login administrativa (/admin/login)
  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  // Permite SSO direto em /inbox?sso=...
  if (pathname === "/inbox" && searchParams.has("sso")) {
    const ssoToken = searchParams.get("sso") || "";
    return NextResponse.redirect(
      new URL(`/api/auth/sso?token=${encodeURIComponent(ssoToken)}`, req.url)
    );
  }

  const cookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const role = parseRoleFromCookie(cookie);

  // Protege /admin* (somente SUPER_ADMIN -> redireciona para /admin/login)
  if (pathname.startsWith("/admin")) {
    if (!role) {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/inbox", req.url));
    }
  }

  // Protege /inbox (qualquer usuário autenticado -> redireciona para /login)
  if (pathname.startsWith("/inbox") && !role) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/inbox/:path*", "/admin/:path*"],
};
