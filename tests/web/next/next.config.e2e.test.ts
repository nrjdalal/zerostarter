import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../stack"

// The pages the build prerenders under web/next/next.config.ts: each answers from Next's prerender cache (x-nextjs-cache), while the query-string image renders per request.

const PRERENDERED = [
  "/",
  "/blog",
  "/docs",
  "/docs/getting-started/scripts",
  "/docs/getting-started/scripts.md",
  "/hire",
  "/llms-full.txt",
  "/llms.txt",
  "/og/blog",
  "/og/docs/getting-started/scripts",
  "/og/home",
  "/resume",
  "/robots.txt",
  "/sitemap.xml",
  "/waitlist",
]

describe.skipIf(!enabled)("web/next/next.config.ts", () => {
  test("every public page is prerendered", async () => {
    for (const path of PRERENDERED) {
      const response = await new Client(WEB).fetch(path)
      expect(response.status, path).toBe(200)
      expect(response.headers.get("x-nextjs-cache"), path).toMatch(/^(HIT|STALE)$/)
    }
  })

  test("the query-string image renders per request", async () => {
    const response = await new Client(WEB).fetch("/og?title=x")
    expect(response.status).toBe(200)
    expect(response.headers.get("x-nextjs-cache")).toBeNull()
  })
})
