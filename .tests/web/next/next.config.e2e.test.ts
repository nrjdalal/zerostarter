import { describe, expect, test } from "bun:test"

import { Client, dev, enabled, WEB } from "../../stack"

const PNG = "/marketing/docs/release/workflow-permissions.png"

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
  test("the image optimizer answers a PNG in the first format the browser accepts", async () => {
    const visitor = new Client(WEB)
    for (const [accept, type] of [
      ["image/avif,image/webp", "image/avif"],
      ["image/webp", "image/webp"],
      ["*/*", "image/png"],
    ]) {
      const response = await visitor.fetch(
        `/_next/image?url=${encodeURIComponent(PNG)}&w=640&q=75`,
        {
          headers: { accept },
        },
      )
      expect(response.status, accept).toBe(200)
      expect(response.headers.get("content-type"), accept).toBe(type)
    }
  })

  test.skipIf(dev)("every public page is prerendered", async () => {
    for (const path of PRERENDERED) {
      const response = await new Client(WEB).fetch(path)
      expect(response.status, path).toBe(200)
      expect(response.headers.get("x-nextjs-cache"), path).toMatch(/^(HIT|STALE)$/)
    }
  })

  test("the sitemap, llms.txt and llms-full.txt carry the docs' own pages", async () => {
    const text = async (path: string) => (await new Client(WEB).fetch(path)).text()
    expect(await text("/sitemap.xml")).toContain("/docs/")
    expect(await text("/llms.txt")).toContain("/docs/")
    expect((await text("/llms-full.txt")).length).toBeGreaterThan(10000)
  })

  test("the query-string image renders per request", async () => {
    const response = await new Client(WEB).fetch("/og?title=x")
    expect(response.status).toBe(200)
    expect(response.headers.get("x-nextjs-cache")).toBeNull()
  })
})
