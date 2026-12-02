import { describe, expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  enabled,
  openDisposable,
  POSTGRES_URL,
  WEB,
  withAgent,
} from "../../../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(console)/console/(access)/users/page.tsx", () => {
  test("the owner gets the users page with the agent listed", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/console/users`)
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain("Users")
      expect(html).toContain("agent@local.host")
    })
  })

  // Under Cache Components the shell's 200 goes out before the gate runs, so below the rung the not-found page arrives under a 200 with noindex; the agent is demoted for the request and put back as owner.
  test.skipIf(!POSTGRES_URL)(
    "below the rung the page is not found, under a 200 with noindex",
    async () => {
      await withAgent(async (agent) => {
        const sql = await openDisposable()
        try {
          await sql`update "user" set role = 'user' where email = ${AGENT_EMAIL}`
          const response = await agent.fetch(`${WEB}/console/users`)
          expect(response.status).toBe(200)
          const html = await response.text()
          expect(html).toMatch(/<meta name="robots" content="noindex"/)
          expect(html).toContain("Page not found")
          expect(html).not.toContain("Everyone with an account")
        } finally {
          await sql`update "user" set role = 'owner' where email = ${AGENT_EMAIL}`
          await sql.end()
        }
      })
    },
  )
})
