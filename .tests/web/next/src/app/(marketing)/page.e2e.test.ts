import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../../stack"

// The landing page in web/next/src/app/(marketing)/page.tsx on a running stack: it renders as HTML with a title. Markup changes with every design pass, so this asserts status and content type, not the page.

describe.skipIf(!enabled)("web/next/src/app/(marketing)/page.tsx", () => {
  test("the landing page renders", async () => {
    const response = await new Client(WEB).fetch("/")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/html")
    expect(await response.text()).toContain("<title>")
  })

  test("the social card goes out as a small picture of this build", async () => {
    const visitor = new Client(WEB)
    const page = await (await visitor.fetch("/")).text()
    const card = page.match(/<img[^>]*Open Graph preview[^>]*>/)![0].replaceAll("&amp;", "&")
    const phone = card.match(/(\/_next\/image\?\S+) 640w/)?.[1]
    expect(phone).toContain(encodeURIComponent("/og?v="))
    const picture = await visitor.fetch(phone!, { headers: { accept: "image/avif,image/webp" } })
    expect(picture.status).toBe(200)
    expect(picture.headers.get("content-type")).toBe("image/avif")
    const shared = await (await visitor.fetch("/og/home")).bytes()
    expect((await picture.bytes()).length).toBeLessThan(shared.length / 2)
    expect(await (await visitor.fetch("/og")).bytes()).toEqual(shared)
  })
})
