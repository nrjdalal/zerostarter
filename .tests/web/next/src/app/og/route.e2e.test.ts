import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/og/route.tsx", () => {
  test("the image renders with and without a title", async () => {
    const visitor = new Client(WEB)
    for (const path of ["/og", "/og?title=Golden&section=Docs"]) {
      const response = await visitor.fetch(path)
      expect(response.status, path).toBe(200)
      expect(response.headers.get("content-type"), path).toContain("image/png")
    }
  })
})
