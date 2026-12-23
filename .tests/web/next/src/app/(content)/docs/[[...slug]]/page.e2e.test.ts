import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../../../stack"

if (features.docs) {
  describe.skipIf(!enabled)("web/next/src/app/(content)/docs/[[...slug]]/page.tsx", () => {
    const visitor = new Client(WEB)

    test("the docs index renders", async () => {
      const response = await visitor.fetch("/docs")
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toContain("text/html")
    })

    test("an unknown docs slug is not found", async () => {
      const response = await visitor.fetch("/docs/nothing-here")
      expect(response.status).toBe(404)
    })
  })
}
