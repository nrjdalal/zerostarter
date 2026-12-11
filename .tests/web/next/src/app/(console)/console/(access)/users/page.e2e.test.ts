import { describe, expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  directives,
  enabled,
  openDisposable,
  POSTGRES_URL,
  PRIVATE_DIRECTIVES,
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

  test.skipIf(!POSTGRES_URL)(
    "below the rung the page answers as a missing path does, under a 200 with noindex and no console data",
    async () => {
      await withAgent(async (agent) => {
        const sql = await openDisposable()
        try {
          const owner = await (await agent.fetch(`${WEB}/console/users`)).text()
          expect(owner).toContain(AGENT_EMAIL)
          expect(owner).toContain("LocalAgent")
          await sql`update "user" set role = 'user' where email = ${AGENT_EMAIL}`
          const answers: [number, string | null][] = []
          for (const path of ["/console/users", "/console/nothing-here"]) {
            const response = await agent.fetch(`${WEB}${path}`)
            const html = await response.text()
            expect(html).toMatch(/<meta name="robots" content="noindex"/)
            expect(html).toContain("Page not found")
            expect(html).not.toContain("__next_error__")
            expect(html).not.toContain("Everyone with an account")
            expect(html).not.toContain(AGENT_EMAIL)
            expect(html).not.toContain("LocalAgent")
            answers.push([response.status, response.headers.get("cache-control")])
          }
          expect(answers[0][0]).toBe(200)
          expect(directives(answers[0][1])).toEqual(expect.arrayContaining(PRIVATE_DIRECTIVES))
          expect(answers[1]).toEqual(answers[0])
        } finally {
          await sql`update "user" set role = 'owner' where email = ${AGENT_EMAIL}`
          await sql.end()
        }
      })
    },
  )
})
