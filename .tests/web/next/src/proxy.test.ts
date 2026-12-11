import { describe, expect, test } from "bun:test"

import { config, proxy } from "../../../../web/next/src/proxy"

describe("web/next/src/proxy.ts", () => {
  test("runs on the PostHog proxy path alone", () => {
    expect(config).toEqual({ matcher: "/ingest/:path*" })
  })

  test("forwards an /ingest request without the app's cookie or authorization", () => {
    const response = proxy(
      new Request("https://example.com/ingest/i-v0-e", {
        headers: {
          authorization: "Bearer fake",
          "content-type": "application/json",
          cookie: "better-auth.session_token=fake",
        },
        method: "POST",
      }) as never,
    )
    const forwarded = response.headers.get("x-middleware-override-headers")?.split(",") ?? []
    expect(forwarded).toContain("content-type")
    expect(forwarded).not.toContain("authorization")
    expect(forwarded).not.toContain("cookie")
    expect(response.headers.get("x-middleware-request-content-type")).toBe("application/json")
    expect(response.headers.get("x-middleware-request-authorization")).toBeNull()
    expect(response.headers.get("x-middleware-request-cookie")).toBeNull()
  })
})
