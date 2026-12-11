import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"

export const proxy = (request: NextRequest) =>
  NextResponse.next({ request: { headers: new Headers(request.headers) } })

export const config = { matcher: "/ingest/:path*" }
