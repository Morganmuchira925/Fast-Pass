import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, homeForRole, verifySessionToken } from "@/lib/session-token";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  const wrongArea =
    (pathname.startsWith("/guard") && session.role === "RESIDENT") ||
    (pathname.startsWith("/resident") && session.role !== "RESIDENT");
  if (wrongArea) {
    const url = req.nextUrl.clone();
    url.pathname = homeForRole(session.role);
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/resident/:path*", "/guard/:path*"] };
