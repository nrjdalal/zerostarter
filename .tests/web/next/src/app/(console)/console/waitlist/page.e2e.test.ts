import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { enabled, WEB, withAgent } from "../../../../../../../stack"

if (features.waitlist) {
  describe.skipIf(!enabled)("web/next/src/app/(console)/console/waitlist/page.tsx", () => {
    test("the owner gets the signups page", async () => {
      await withAgent(async (agent) => {
        const response = await agent.fetch(`${WEB}/console/waitlist`)
        expect(response.status).toBe(200)
        expect(await response.text()).toContain("Signups")
      })
    })
  })
}
