import { afterAll, describe, expect, test } from "bun:test"

import {
  API,
  enabled,
  openDisposable,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_ID,
  seedUser,
} from "../../../../stack"

// WHY: the stack and this suite read one CRON_SECRET, the root .env's, so the job is called as a Vercel schedule calls it.

const PRUNE = `${API}/api/jobs/prune-sessions`

describe.skipIf(!enabled)("api/hono/src/routers/jobs.ts", () => {
  afterAll(async () => {
    if (POSTGRES_URL) await removeSeededUser()
  })

  test("a call without the secret is refused", async () => {
    expect((await fetch(PRUNE)).status).toBe(401)
  })

  test.skipIf(!POSTGRES_URL)("prune-sessions deletes the expired sessions alone", async () => {
    await seedUser()
    const sql = await openDisposable()
    await sql`insert into "session" (id, user_id, token, expires_at, updated_at) values
      ('golden-expired', ${SEEDED_ID}, 'golden-expired-token', now() - interval '1 day', now()),
      ('golden-live', ${SEEDED_ID}, 'golden-live-token', now() + interval '1 day', now())`
    const res = await fetch(PRUNE, {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
    })
    const left = [...(await sql`select id from "session" where user_id = ${SEEDED_ID}`)]
    await sql.end()
    expect({ body: await res.json(), left, status: res.status }).toEqual({
      body: { data: { deleted: 1 } },
      left: [{ id: "golden-live" }],
      status: 200,
    })
  })
})
