import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../../stack"

if (features.docs) {
  describe.skipIf(!enabled)("web/next/src/app/api/search/route.ts", () => {
    test("a word of the docs index's title answers a list of hits", async () => {
      const visitor = new Client(WEB)
      const index = await (await visitor.fetch("/docs")).text()
      const word = index.match(/<title>([\p{L}\p{N}]+)/u)?.[1]
      const { status, body } = await visitor.json<unknown[]>(`/api/search?query=${word}`)
      expect(status).toBe(200)
      expect(Array.isArray(body)).toBe(true)
      expect(body.length).toBeGreaterThan(0)
    })
  })
}
