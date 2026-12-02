import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(content)/docs/[[...slug]]/page.tsx", () => {
  const visitor = new Client(WEB)

  test("the docs index and a page render", async () => {
    for (const path of ["/docs", "/docs/getting-started/scripts"]) {
      const response = await visitor.fetch(path)
      expect(response.status, path).toBe(200)
      expect(response.headers.get("content-type"), path).toContain("text/html")
    }
  })

  test("a docs page's og:image URL carries the build stamp", async () => {
    const html = await (await visitor.fetch("/docs/getting-started/scripts")).text()
    const image = html.match(/property="og:image" content="([^"]*)"/)?.[1]
    expect(image).toMatch(/\/og\/docs\/getting-started\/scripts\?v=\d+\.\d+\.\d+/)
  })

  test("an unknown docs slug is not found", async () => {
    const response = await visitor.fetch("/docs/nothing-here")
    expect(response.status).toBe(404)
  })
})
