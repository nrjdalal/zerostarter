import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../../../../stack"

if (features.allowlist) {
  describe.skipIf(!enabled)(
    "web/next/src/app/(console)/console/(access)/allowlist/page.tsx",
    () => {
      test("the owner gets the allowlist page", async () => {
        await withAgent(async (agent) => {
          const response = await agent.fetch(`${WEB}/console/allowlist`)
          expect(response.status).toBe(200)
          expect(await response.text()).toContain("Allowlist")
        })
      })
    },
  )
}
