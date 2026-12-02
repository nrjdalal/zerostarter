import { type NextRequest, NextResponse } from "next/server"

export function proxy(request: NextRequest) {
  if (request.cookies.getAll().some(({ name }) => name.endsWith("session_token"))) return
  return request.nextUrl.pathname.startsWith("/console")
    ? NextResponse.rewrite(new URL("/_404", request.url))
    : NextResponse.redirect(new URL("/", request.url))
}

export const config = { matcher: ["/console/:path*", "/dashboard/:path*"] }
