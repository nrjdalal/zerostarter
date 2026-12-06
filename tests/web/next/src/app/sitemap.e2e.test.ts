import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/sitemap.ts", () => {
  test("sitemap.xml answers with the docs in it", async () => {
    const response = await new Client(WEB).fetch("/sitemap.xml")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("xml")
    expect(await response.text()).toContain("/docs")
  })

  test("sitemap.xml lists the home, the docs and the blog posts, sorted, under a must-revalidate header", async () => {
    const response = await new Client(WEB).fetch("/sitemap.xml")
    expect(response.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate")
    const xml = await response.text()
    expect(xml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
    expect(locs[0]).toBe("/")
    expect(locs.some((path) => path.startsWith("/docs/"))).toBe(true)
    expect(locs.some((path) => path.startsWith("/blog/"))).toBe(true)
    expect(locs.slice(1)).toEqual(locs.slice(1).toSorted((a, b) => a.localeCompare(b)))
  })
})
