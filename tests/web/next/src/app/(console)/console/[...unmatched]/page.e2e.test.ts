import { describe, expect, test } from "bun:test"

import { enabled, WEB, withAgent } from "../../../../../../../stack"

// Under Cache Components the console's shell sends its 200 before the path resolves, so a signed-in visitor gets the not-found page under a 200 with noindex.
describe.skipIf(!enabled)("web/next/src/app/(console)/console/[...unmatched]/page.tsx", () => {
  test("an unknown console path is not found for the owner, under a 200 with noindex", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/console/nothing-here`)
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toMatch(/<meta name="robots" content="noindex"/)
      expect(html).toContain("your role does not reach it")
    })
  })
})
