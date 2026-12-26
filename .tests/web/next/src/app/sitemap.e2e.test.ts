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

  test("only a blog post names the day it last changed, since the other pages hold no date", async () => {
    const xml = await (await new Client(WEB).fetch("/sitemap.xml")).text()
    const dated = xml.split("<url>").filter((entry) => entry.includes("<lastmod>"))
    expect(dated.filter((entry) => !entry.includes("/blog/"))).toEqual([])
    expect(dated.length > 0).toBe(features.blog)
  })
})
