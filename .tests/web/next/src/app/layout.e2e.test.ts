import { describe, expect, test } from "bun:test"

import { routes } from "../../../../../web/next/src/lib/routes"
import { API, Client, enabled, WEB, withAgent } from "../../../../stack"
import { hydrated, openView } from "../../../../view"

// The root layout in web/next/src/app/layout.tsx on a running stack: it renders the document, and the Speed Insights beacon it mounts only on Vercel is absent here, since off Vercel the beacon would post to a route nothing serves. A local-stage stack is the only kind this suite runs against, so the Vercel half of that switch is not observable from here.

describe.skipIf(!enabled)("web/next/src/app/layout.tsx", () => {
  test("the page loads no Speed Insights beacon off Vercel", async () => {
    await using view = await openView()
    await view.navigate(WEB)
    await view.evaluate(hydrated("document.body"))
    // WHY: the beacon adds its script once the page has hydrated, so the served HTML never shows it.
    await view.evaluate("new Promise((resolve) => setTimeout(resolve, 200))")
    expect(
      await view.evaluate(`document.querySelectorAll("script[src*=speed-insights]").length`),
    ).toBe(0)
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

  test("each page type carries its og:title, twitter:title and an og:image that renders", async () => {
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
      expect(meta("og:title"), path).toBeTruthy()
      expect(meta("twitter:title"), path).toBe(meta("og:title"))
      const image = new URL((meta("og:image") ?? "").replaceAll("&amp;", "&"), WEB)
      const png = await visitor.fetch(image.pathname + image.search)
      expect(png.status, path).toBe(200)
      expect(png.headers.get("content-type"), path).toContain("image/png")
    }
  })

  test("every route carries a title of its own, naming the site, and a canonical at its own path on the app URL", async () => {
    const seen: { title?: string; canonical?: string; path: string }[] = []
    const check = async (client: Client, path: string) => {
      const html = await (await client.fetch(`${WEB}${path}`)).text()
      seen.push({
        title: html.match(/<title>([^<]+)<\/title>/)?.[1],
        canonical: html.match(/<link rel="canonical" href="([^"]+)"/)?.[1],
        path,
      })
    }
    const visitor = new Client(WEB)
    const siteName = (await (await visitor.fetch("/")).text()).match(
      /property="og:site_name" content="([^"]+)"/,
    )?.[1]
    const post = (await (await visitor.fetch("/blog")).text()).match(/href="(\/blog\/[^"/]+)"/)?.[1]
    for (const path of [
      "/",
      "/blog",
      post ?? "/blog/missing",
      "/docs/getting-started/scripts",
      "/docs/manage/dashboard",
      "/docs/manage/waitlist",
      "/hire",
      "/resume",
      "/waitlist",
    ]) {
      await check(visitor, path)
    }
    await withAgent(async (agent) => {
      for (const { path } of routes) await check(agent, path)
    })
    const shared = (title?: string) => seen.filter((row) => row.title === title).length > 1
    expect(
      seen.map(({ path, canonical, title }) => ({
        canonical,
        ownTitle: !!siteName && !!title?.includes(siteName) && !shared(title),
        path,
      })),
    ).toEqual(
      seen.map(({ path }) => ({
        canonical: new URL(path, WEB).href.replace(/\/$/, ""),
        ownTitle: true,
        path,
      })),
    )
  })
})
