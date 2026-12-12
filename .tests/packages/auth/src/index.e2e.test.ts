import { describe, expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  enabled,
  openDisposable,
  POSTGRES_URL,
  signInAsAgent,
  signOut,
} from "../../../stack"

// The session hooks in packages/auth/src/index.ts on a running stack: a sign-in and a session refresh each stamp the account's last_active_at with the session's own time, leave updated_at as it was, and a sign-out keeps the stamp. Only when E2E_POSTGRES_URL names the database, since no route reads either column back.

type Stamps = { last_active_at: Date | null; updated_at: Date }

describe.skipIf(!enabled || !POSTGRES_URL)("packages/auth/src/index.ts", () => {
  test("a sign-in and a refresh stamp last active, and a sign-out keeps it", async () => {
    const sql = await openDisposable()
    try {
      const stamps = async () =>
        (
          (await sql`select last_active_at, updated_at from "user" where email = ${AGENT_EMAIL}`) as Stamps[]
        )[0]
      const newestSession = async () =>
        (
          (await sql`select session.updated_at from session join "user" on "user".id = session.user_id where "user".email = ${AGENT_EMAIL} order by session.updated_at desc limit 1`) as {
            updated_at: Date
          }[]
        )[0].updated_at

      const agent = await signInAsAgent()
      try {
        await sql`update "user" set last_active_at = null, updated_at = now() - interval '1 day' where email = ${AGENT_EMAIL}`
        const before = await stamps()

        const again = await signInAsAgent()
        await signOut(again)
        const created = await stamps()
        expect(created.last_active_at).not.toBeNull()
        expect(created.updated_at).toEqual(before.updated_at)

        // WHY: a session refreshes once it is a day into its week, so moving its expiry an hour out makes the next uncached read refresh it.
        await sql`update session set expires_at = now() + interval '1 hour' from "user" where "user".id = session.user_id and "user".email = ${AGENT_EMAIL}`
        await sql`update "user" set last_active_at = now() - interval '2 days' where email = ${AGENT_EMAIL}`
        const { status } = await agent.json("/api/auth/get-session?disableCookieCache=true")
        expect(status).toBe(200)
        const refreshed = await stamps()
        expect(refreshed.last_active_at).toEqual(await newestSession())
        expect(refreshed.updated_at).toEqual(before.updated_at)
      } finally {
        await signOut(agent)
      }
      expect((await stamps()).last_active_at).not.toBeNull()
    } finally {
      await sql.end()
    }
  })
})
