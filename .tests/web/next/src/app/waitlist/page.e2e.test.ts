import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { Client, enabled, WEB } from "../../../../../stack"

if (features.waitlist) {
  describe.skipIf(!enabled)("web/next/src/app/waitlist/page.tsx", () => {
    test("the waitlist page renders", async () => {
      const response = await new Client(WEB).fetch("/waitlist")
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toContain("text/html")
    })
  })
}
