import { afterAll, beforeAll, describe, expect, test } from "bun:test"

import {
  AGENT_EMAIL,
  API,
  Client,
  enabled,
  normalize,
  POSTGRES_URL,
  removeSeededUser,
  SEEDED_ID,
  seedUser,
  signInAs,
  signInAsAgent,
  signOut,
  withBannedAgent,
  withSql,
} from "../../../../stack"

// The signed-in reads in api/hono/src/routers/v1.ts on a running stack: an anonymous caller is refused with the envelope, and the agent reads its session and its user back with exactly the documented fields. Golden after normalize().

type Sessions = {
  data: { more: boolean; sessions: { id: string; updatedAt: string; userAgent: string | null }[] }
}

const endSession = (client: Client, id: string) =>
  client.send<{ data: { ended: boolean } }>("DELETE", "/api/v1/sessions", { id })

const withSeeded = async (step: (sql: Bun.SQL) => Promise<void>) => {
  await seedUser()
  try {
    await withSql(step)
  } finally {
    await removeSeededUser()
  }
}

const addSessions = (sql: Bun.SQL, count: number) =>
  sql`insert into session (id, token, user_id, user_agent, created_at, updated_at, expires_at)
    select 'golden-' || n, 'golden-token-' || n, ${SEEDED_ID}, 'made-up', now() - interval '3 days',
      now() - n * interval '1 minute', now() + interval '1 day'
    from generate_series(1, ${count}::int) n`

const addOlder = (sql: Bun.SQL) =>
  sql`insert into session (id, token, user_id, user_agent, created_at, updated_at, expires_at)
    values ('golden-older', 'golden-token-older', ${SEEDED_ID}, 'made-up', now(), now() - interval '2 days', now() + interval '1 day')`

const idOf = async (client: Client) =>
  (await client.json<{ data: { id: string } }>("/api/v1/session")).body.data.id

const left = async (sql: Bun.SQL, id: string) =>
  (await sql`select 1 from session where id = ${id}`).length

describe.skipIf(!enabled)("api/hono/src/routers/v1.ts", () => {
  let agent: Client

  beforeAll(async () => {
    agent = await signInAsAgent()
  })

  afterAll(async () => {
    await signOut(agent)
  })

  test("an anonymous caller is refused", async () => {
    const { status, body } = await new Client(API).json("/api/v1/user")
    expect(status).toBe(401)
    expect(body).toMatchSnapshot()
  })

  test.skipIf(!POSTGRES_URL)("a banned user is refused", async () => {
    await withBannedAgent(async (banned) => {
      expect((await banned.json("/api/v1/session")).status).toBe(401)
      expect((await banned.json("/api/v1/user")).status).toBe(401)
      expect((await banned.json("/api/v1/sessions")).status).toBe(401)
      expect((await endSession(banned, "made-up")).status).toBe(401)
    })
  })

  test("the session and the user read back as documented", async () => {
    const session = await agent.json("/api/v1/session")
    const user = await agent.json<{ data: { email: string } }>("/api/v1/user")
    expect(session.status).toBe(200)
    expect(user.status).toBe(200)
    expect(user.body.data.email).toBe(AGENT_EMAIL)
    expect(normalize({ session: session.body, user: user.body })).toMatchSnapshot()
  })

  test("nobody signed in reads no sessions and ends none", async () => {
    const anonymous = new Client(API)
    expect((await anonymous.json("/api/v1/sessions")).status).toBe(401)
    expect((await endSession(anonymous, "made-up")).status).toBe(401)
  })

  describe.skipIf(!POSTGRES_URL)("a person's other sessions", () => {
    test("each is an id, a browser and a time", async () => {
      await withSeeded(async (sql) => {
        const person = await signInAs(sql, SEEDED_ID)
        await addSessions(sql, 2)
        await sql`update session set expires_at = now() - interval '1 minute' where id = 'golden-2'`
        await addOlder(sql)
        const { body, status } = await person.json<Sessions>("/api/v1/sessions")
        expect(status).toBe(200)
        expect(body).toEqual({
          data: {
            more: false,
            sessions: ["golden-1", "golden-older"].map((id) => ({
              id,
              userAgent: "made-up",
              updatedAt: expect.any(String),
            })),
          },
        })
      })
    })

    test("a long list is cut, says so, and one that it left out ends too", async () => {
      await withSeeded(async (sql) => {
        const person = await signInAs(sql, SEEDED_ID)
        await addSessions(sql, 60)
        const { body } = await person.json<Sessions>("/api/v1/sessions")
        expect(body.data.more).toBe(true)
        const ids = body.data.sessions.map(({ id }) => id)
        expect(ids).toEqual(ids.map((_, at) => `golden-${at + 1}`))
        expect(ids).not.toContain("golden-60")
        expect((await endSession(person, "golden-60")).body).toEqual({ data: { ended: true } })
        expect(await left(sql, "golden-60")).toBe(0)
      })
    })

    test("a log out says whether it ended the session", async () => {
      await withSeeded(async (sql) => {
        const person = await signInAs(sql, SEEDED_ID)
        await addSessions(sql, 1)
        const [somebody, own] = [await idOf(agent), await idOf(person)]
        expect(await endSession(person, "golden-1")).toEqual({
          body: { data: { ended: true } },
          status: 200,
        })
        expect(await left(sql, "golden-1")).toBe(0)
        for (const id of ["golden-1", somebody, "made-up", own]) {
          expect(await endSession(person, id)).toEqual({
            body: { data: { ended: false } },
            status: 200,
          })
        }
        expect(await left(sql, somebody)).toBe(1)
        expect(await left(sql, own)).toBe(1)
      })
    })

    test("a session that has ended reads none and ends none", async () => {
      await withSeeded(async (sql) => {
        const person = await signInAs(sql, SEEDED_ID)
        await addSessions(sql, 1)
        const own = await idOf(person)
        await sql`delete from session where id = ${own}`
        expect((await person.json("/api/v1/sessions")).status).toBe(401)
        expect((await endSession(person, "golden-1")).status).toBe(401)
        expect(await left(sql, "golden-1")).toBe(1)
      })
    })

    test("the list holds the person's own sessions, as before", async () => {
      await withSeeded(async (sql) => {
        const person = await signInAs(sql, SEEDED_ID)
        const other = await idOf(await signInAs(sql, SEEDED_ID, SEEDED_ID))
        await addSessions(sql, 1)
        const { body } = await person.json<Sessions>("/api/v1/sessions")
        const { data } = (await endSession(person, other)).body
        expect({
          ended: data.ended,
          left: await left(sql, other),
          listed: body.data.sessions.map(({ id }) => id),
        }).toEqual({ ended: false, left: 1, listed: ["golden-1"] })
      })
    })

    test("somebody who acts as the person reads and ends the same ones", async () => {
      await withSeeded(async (sql) => {
        const acting = await signInAs(sql, SEEDED_ID, SEEDED_ID)
        await addSessions(sql, 1)
        const { body } = await acting.json<Sessions>("/api/v1/sessions")
        expect(body.data.sessions.map(({ id }) => id)).toEqual(["golden-1"])
        expect((await endSession(acting, "golden-1")).body).toEqual({ data: { ended: true } })
      })
    })
  })
})
