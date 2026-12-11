import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

export const proxy = (request: NextRequest) => {
  const headers = new Headers(request.headers)
  headers.delete("authorization")
  headers.delete("cookie")
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: "/ingest/:path*" }
