import { describe, expect, test } from "bun:test"

import { API, Client, enabled, WEB } from "../../../../stack"

// The root layout in web/next/src/app/layout.tsx on a running stack: it renders the document, and the Speed Insights beacon it mounts only on Vercel is absent here, since off Vercel the beacon would post to a route nothing serves. A local-stage stack is the only kind this suite runs against, so the Vercel half of that switch is not observable from here.

describe.skipIf(!enabled)("web/next/src/app/layout.tsx", () => {
  test("the document renders without the Speed Insights beacon off Vercel", async () => {
    const response = await new Client(WEB).fetch("/")
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).toContain("<html")
    expect(html).not.toContain("/_vercel/speed-insights")
  })

  test("the home and a docs page carry the commit version in their og:image URLs", async () => {
    const { body } = await new Client(API).json<{ data: { version: string } }>("/api/health")
    for (const path of ["/", "/docs/getting-started/scripts"]) {
      const html = await (await new Client(WEB).fetch(path)).text()
      expect(html.match(/property="og:image" content="[^"]*\?v=([^"]+)"/)?.[1]).toBe(
        body.data.version,
      )
    }
  })

  test("each page type carries its title, og:title, twitter:title and an og:image that renders", async () => {
    const visitor = new Client(WEB)
    const post = (await (await visitor.fetch("/blog")).text()).match(/href="(\/blog\/[^"/]+)"/)?.[1]
    for (const path of [
      "/",
      "/docs/getting-started/scripts",
      "/blog",
      post ?? "/blog/missing",
      "/hire",
    ]) {
      const html = await (await visitor.fetch(path)).text()
      const meta = (key: string) =>
        html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]
      expect(html.match(/<title>([^<]+)<\/title>/)?.[1], path).toBeTruthy()
      expect(meta("og:title"), path).toBeTruthy()
      expect(meta("twitter:title"), path).toBe(meta("og:title"))
      const image = new URL((meta("og:image") ?? "").replaceAll("&amp;", "&"), WEB)
      const png = await visitor.fetch(image.pathname + image.search)
      expect(png.status, path).toBe(200)
      expect(png.headers.get("content-type"), path).toContain("image/png")
    }
  })
})
