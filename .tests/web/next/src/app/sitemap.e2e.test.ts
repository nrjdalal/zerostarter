import { describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/sitemap.ts", () => {
  test("sitemap.xml answers as XML", async () => {
    const response = await new Client(WEB).fetch("/sitemap.xml")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("xml")
  })

  test("sitemap.xml lists the home, and the docs and the blog posts while they are on, sorted, under a must-revalidate header", async () => {
    const response = await new Client(WEB).fetch("/sitemap.xml")
    expect(response.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate")
    const xml = await response.text()
    expect(xml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname)
    expect(locs[0]).toBe("/")
    expect(locs.includes("/docs")).toBe(features.docs)
    expect(locs.some((path) => path.startsWith("/blog/"))).toBe(features.blog)
    expect(locs.slice(1)).toEqual(locs.slice(1).toSorted((a, b) => a.localeCompare(b)))
  })

  test("the home and the docs pages name no day they last changed, since they hold no date, and blog posts do", async () => {
    const xml = await (await new Client(WEB).fetch("/sitemap.xml")).text()
    const dated = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>/g)].map(
      (m) => new URL(m[1]).pathname,
    )
    expect(dated.filter((path) => path === "/" || /^\/docs(\/|$)/.test(path))).toEqual([])
    expect(dated.some((path) => path.startsWith("/blog/"))).toBe(features.blog)
  })
})
