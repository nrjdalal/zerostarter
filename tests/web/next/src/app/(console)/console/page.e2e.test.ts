import { describe, expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  Client,
  enabled,
  POSTGRES_URL,
  WEB,
  withAgent,
  withAgentAs,
} from "../../../../../../stack"

const TEXT = "Intentionally minimal"

describe.skipIf(!enabled)("web/next/src/app/(console)/console/page.tsx", () => {
  test("an anonymous visitor's response holds none of the console home", async () => {
    expect(await (await new Client(WEB).fetch("/console")).text()).not.toContain(TEXT)
  })

  test.skipIf(!POSTGRES_URL)("a user's response holds none of the console home", async () => {
    await withAgentAs("user", async (agent) => {
      expect(await (await agent.fetch(`${WEB}/console`)).text()).not.toContain(TEXT)
    })
  })

  test.skipIf(!POSTGRES_URL)(
    "a demoted owner keeps the console home while its cache cookie lasts, and the API refuses at once",
    async () => {
      await withAgentAs("owner", async (agent) => {
        await agent.fetch("/api/auth/get-session")
        const sql = new Bun.SQL(POSTGRES_URL)
        await sql`update "user" set role = 'user' where email = ${AGENT_EMAIL}`
        await sql.end()
        expect(await (await agent.fetch(`${WEB}/console`)).text()).toContain(TEXT)
        expect((await agent.fetch("/api/v1/admin/users")).status).toBe(403)
      })
    },
  )

  test("the owner's response holds the console home", async () => {
    await withAgent(async (agent) => {
      expect(await (await agent.fetch(`${WEB}/console`)).text()).toContain(TEXT)
    })
  })
})
