import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../../../stack"

if (features.docs) {
  describe.skipIf(!enabled)("web/next/src/app/og/docs/[[...slug]]/route.tsx", () => {
    test("the docs index has an image", async () => {
      const response = await new Client(WEB).fetch("/og/docs")
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toContain("image/png")
    })
  })
}
