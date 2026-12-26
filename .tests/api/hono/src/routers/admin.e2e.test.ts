import { afterAll, beforeAll, describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import {
  AGENT_EMAIL,
  API,
  Client,
  enabled,
  normalize,
  openDisposable,
  POSTGRES_URL,
  racing,
  removeSeededUser,
  SEEDED_EMAIL,
  SEEDED_ID,
  SEEDED_OWNER_EMAIL,
  SEEDED_OWNER_ID,
  seedUser,
  signInAsAgent,
  signOut,
  waitForBlocked,
  withAgentAs,
} from "../../../../stack"

// The console routes in api/hono/src/routers/admin.ts on a running stack, as the owner: the agent in the users list, the refusal to change one's own role, a seeded account promoted then banned and unbanned (only when E2E_POSTGRES_URL names the database, since no route creates a user), the activity those writes leave, bans that race another write to the same account, sets that race each other without a deadlock, and the allowlist and waitlist as the console sees them. Golden after normalize(). Re-runnable: rows a dead run left are removed first.

type Outcome = { id: string; ok: boolean; code?: string; message?: string }
type Batch = { data: { results: Outcome[] } }
type Users = { data: { users: { banned: boolean; email: string; id: string; role: string }[] } }
type Activity = { data: { events: unknown[]; total: number } }
type Rules = { data: { rules: { id: string; value: string }[] } }
type Signups = { data: { signups: { email: string; id: string }[] } }

const ALLOWLIST_VALUE = "golden.allow@example.com"
const WAITLIST_EMAIL = "golden.wait@example.com"

describe.skipIf(!enabled)("api/hono/src/routers/admin.ts", () => {
  let agent: Client

  const banSet = (ids: string[]) =>
    agent.send<Batch>("PATCH", "/api/v1/admin/users/status", { banned: true, ids })

  let agentId = ""
  let activityBefore = 0

  const staleRules = async () => {
    const { body } = await agent.json<Rules>("/api/v1/admin/allowlist?perPage=100")
    return body.data.rules.filter((row) => row.value === ALLOWLIST_VALUE).map((row) => row.id)
  }

  const staleSignups = async () => {
    const { body } = await agent.json<Signups>("/api/v1/admin/waitlist?perPage=100")
    return body.data.signups.filter((row) => row.email === WAITLIST_EMAIL).map((row) => row.id)
  }

  beforeAll(async () => {
    agent = await signInAsAgent()
    const user = await agent.json<{ data: { id: string } }>("/api/v1/user")
    agentId = user.body.data.id
    const rules = features.allowlist ? await staleRules() : []
    if (rules.length > 0) await agent.send("DELETE", "/api/v1/admin/allowlist", { ids: rules })
    const signups = features.waitlist ? await staleSignups() : []
    if (signups.length > 0) await agent.send("DELETE", "/api/v1/admin/waitlist", { ids: signups })
    if (POSTGRES_URL) await removeSeededUser()
  })

  afterAll(async () => {
    try {
      if (POSTGRES_URL) await removeSeededUser()
    } finally {
      await signOut(agent)
    }
  })

  test("the users list holds the agent as owner", async () => {
    const { status, body } = await agent.json<Users>(
      `/api/v1/admin/users?q=${encodeURIComponent(AGENT_EMAIL)}`,
    )
    expect(status).toBe(200)
    const me = body.data.users.find((u) => u.email === AGENT_EMAIL)
    expect(me && me.role).toBe("owner")
    expect(normalize(me)).toMatchSnapshot()
  })

  test("an owner cannot change its own role", async () => {
    const { status, body } = await agent.send<Batch>("PATCH", "/api/v1/admin/users/role", {
      ids: [agentId],
      role: "member",
    })
    expect(status).toBe(200)
    expect(body.data.results[0].ok).toBe(false)
    expect(normalize(body)).toMatchSnapshot()
  })

  test.skipIf(!POSTGRES_URL)("a seeded account is promoted, banned, and unbanned", async () => {
    await seedUser()
    const before = await agent.json<Activity>("/api/v1/admin/activity")
    activityBefore = before.body.data.total
    const promoted = await agent.send<Batch>("PATCH", "/api/v1/admin/users/role", {
      ids: [SEEDED_ID],
      role: "member",
    })
    const banned = await agent.send<Batch>("PATCH", "/api/v1/admin/users/status", {
      banned: true,
      ids: [SEEDED_ID],
    })
    const listed = await agent.json<Users>("/api/v1/admin/users")
    const seeded = listed.body.data.users.find((u) => u.email === SEEDED_EMAIL)
    expect(seeded && seeded.role).toBe("member")
    expect(seeded && seeded.banned).toBe(true)
    const unbanned = await agent.send<Batch>("PATCH", "/api/v1/admin/users/status", {
      banned: false,
      ids: [SEEDED_ID],
    })
    expect(
      normalize({ banned: banned.body, promoted: promoted.body, unbanned: unbanned.body }),
    ).toMatchSnapshot()
  })

  test.skipIf(!POSTGRES_URL)("the activity log records those writes, newest first", async () => {
    const { status, body } = await agent.json<Activity>("/api/v1/admin/activity")
    expect(status).toBe(200)
    const fresh = body.data.events.slice(0, body.data.total - activityBefore)
    expect(fresh.length).toBe(3)
    expect(normalize(fresh)).toMatchSnapshot()
  })

  test.skipIf(!POSTGRES_URL)("the users list sorts by the stored last active", async () => {
    await seedUser()
    const sql = await openDisposable()
    try {
      await sql`update "user" set last_active_at = now() + interval '1 day' where id = ${SEEDED_ID}`
    } finally {
      await sql.end()
    }
    const { body } = await agent.json<Users>(
      "/api/v1/admin/users?sort=lastActive&dir=desc&perPage=2",
    )
    expect(body.data.users.map((u) => u.email)).toEqual([SEEDED_EMAIL, AGENT_EMAIL])
  })

  test.skipIf(!POSTGRES_URL)("the search can use the trigram indexes", async () => {
    const sql = await openDisposable()
    try {
      // WHY: a table this small is cheaper to scan, so the planner is told not to, which leaves the indexes as the only plan when they fit the search's predicate.
      const plan = await sql.begin(async (tx) => {
        await tx`set local enable_seqscan = off`
        return tx`explain select id from "user" where name ilike '%seed%' or email ilike '%seed%'`
      })
      const text = plan.map((row: { "QUERY PLAN": string }) => row["QUERY PLAN"]).join("\n")
      expect(text).toContain("user_name_trgm_idx")
      expect(text).toContain("user_email_trgm_idx")
    } finally {
      await sql.end()
    }
  })

  test.skipIf(!POSTGRES_URL)(
    "a ban racing another write to the same owner weighs the row it locked",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
        const [{ body }] = await racing(
          sql,
          (writer) => writer`update "user" set banned = true where id = ${SEEDED_ID}`,
          () => banSet([SEEDED_ID]),
        )
        expect(body.data.results).toEqual([{ id: SEEDED_ID, ok: true }])
      } finally {
        await sql.end()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "a ban weighs a target made an owner while it waited on that target's lock",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"owner"})`
        const [{ body }] = await racing(
          sql,
          (writer) => writer`update "user" set role = 'owner' where id = ${SEEDED_ID}`,
          () => banSet([SEEDED_OWNER_ID, SEEDED_ID]),
        )
        expect(body.data.results).toEqual([
          { id: SEEDED_OWNER_ID, ok: true },
          { id: SEEDED_ID, ok: true },
        ])
      } finally {
        await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
        await sql.end()
      }
    },
  )

  // WHY: with the agent an admin and no owner left, the account made an owner mid-race is the only owner, so the race does not hang on where Postgres stores the agent's row.
  test.skipIf(!POSTGRES_URL)(
    "two sets racing a promotion between their reads and their locks both answer",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"user"})`
        await withAgentAs("admin", async (admin) => {
          const answers = await racing(
            sql,
            (writer) => writer`select id from "user" where id = ${SEEDED_OWNER_ID} for update`,
            () =>
              admin.send<Batch>("PATCH", "/api/v1/admin/users/role", {
                ids: [SEEDED_OWNER_ID, SEEDED_ID],
                role: "member",
              }),
            async () => {
              await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
              return admin.send<Batch>("PATCH", "/api/v1/admin/users/status", {
                banned: true,
                ids: [SEEDED_OWNER_ID, SEEDED_ID],
              })
            },
          )
          expect(
            answers.map(({ body, status }) => ({
              results: body.data?.results.map(({ id, code, ok }) => ({ id, code, ok })),
              status,
            })),
          ).toEqual([
            {
              results: [
                { id: SEEDED_OWNER_ID, code: undefined, ok: true },
                { id: SEEDED_ID, code: "FORBIDDEN", ok: false },
              ],
              status: 200,
            },
            {
              results: [
                { id: SEEDED_OWNER_ID, code: undefined, ok: true },
                { id: SEEDED_ID, code: "FORBIDDEN", ok: false },
              ],
              status: 200,
            },
          ])
        })
      } finally {
        await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
        await sql.end()
      }
    },
  )

  // WHY: dead versions of the agent's row are vacuumed so the promoted row reuses an earlier line pointer and an owner scan in table order meets it before the agent's, the layout where locking the owners apart from the targets deadlocked; the update inside the race decides where the promoted row lands, so a setup whose layout misses is retried.
  test.skipIf(!POSTGRES_URL)(
    "two sets racing a promotion stored ahead of an older owner both answer",
    async () => {
      const sql = await openDisposable()
      try {
        const attempts = 10
        for (let attempt = 1; attempt <= attempts; attempt++) {
          await sql`delete from "user" where id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
          for (let i = 0; i < 3; i++) {
            await sql`update "user" set updated_at = updated_at where id = ${agentId}`
          }
          await sql.unsafe(`vacuum "user"`)
          await seedUser()
          await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"user"})`
          let layout: { id: string }[] = []
          const answers = await racing(
            sql,
            (writer) => writer`select id from "user" where id = ${SEEDED_OWNER_ID} for update`,
            () =>
              agent.send<Batch>("PATCH", "/api/v1/admin/users/role", {
                ids: [SEEDED_OWNER_ID, SEEDED_ID],
                role: "member",
              }),
            async () => {
              await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
              layout =
                await sql`select id from "user" where id in (${SEEDED_ID}, ${agentId}) order by ctid`
              return banSet([SEEDED_OWNER_ID, agentId])
            },
          )
          if (layout.map((row) => row.id).join() !== [SEEDED_ID, agentId].join()) continue
          expect(
            answers.map(({ body, status }) => ({
              results: body.data?.results.map(({ id, code, ok }) => ({ id, code, ok })),
              status,
            })),
          ).toEqual([
            {
              results: [
                { id: SEEDED_OWNER_ID, code: undefined, ok: true },
                { id: SEEDED_ID, code: undefined, ok: true },
              ],
              status: 200,
            },
            {
              results: [
                { id: SEEDED_OWNER_ID, code: undefined, ok: true },
                { id: agentId, code: "FORBIDDEN", ok: false },
              ],
              status: 200,
            },
          ])
          return
        }
        throw new Error(`could not force the layout in ${attempts} tries`)
      } finally {
        await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
        await sql.end()
      }
    },
  )

  // WHY: the test's own connection stands in for an owner's set on the acting admin, taking the admin's row and then the owner's in id order, while the admin's set records its activity, whose actor_id key-shares the admin's row.
  test.skipIf(!POSTGRES_URL)(
    "an owner's set on the acting admin does not deadlock with the admin's set",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      const ownerId = `${agentId}z`
      try {
        await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${ownerId}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"owner"})`
        await withAgentAs("admin", async (admin) => {
          const writer = await sql.reserve()
          try {
            await writer`begin`
            await writer`select id from "user" where id = ${agentId} for update`
            const answer = admin.send<Batch>("PATCH", "/api/v1/admin/users/role", {
              ids: [SEEDED_ID],
              role: "member",
            })
            await waitForBlocked(sql, 1)
            const owner = await writer`select id from "user" where id = ${ownerId} for update`.then(
              () => "locked",
              (error) => error.errno ?? error.code,
            )
            await writer`commit`
            const { body, status } = await answer
            expect({ owner, results: body.data?.results, status }).toEqual({
              owner: "locked",
              results: [{ id: SEEDED_ID, ok: true }],
              status: 200,
            })
          } finally {
            writer.release()
          }
        })
      } finally {
        await sql`delete from "user" where id = ${ownerId}`
        await sql.end()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)("two bans on two different owners both answer", async () => {
    await seedUser()
    const sql = await openDisposable()
    try {
      await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
      await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"owner"})`
      const answers = await racing(
        sql,
        (writer) => writer`select id from "user" where id = ${SEEDED_OWNER_ID} for update`,
        () => banSet([SEEDED_OWNER_ID]),
        () => banSet([SEEDED_ID]),
      )
      expect(answers.map(({ body, status }) => ({ results: body.data?.results, status }))).toEqual([
        { results: [{ id: SEEDED_OWNER_ID, ok: true }], status: 200 },
        { results: [{ id: SEEDED_ID, ok: true }], status: 200 },
      ])
    } finally {
      await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
      await sql.end()
    }
  })

  test.skipIf(!POSTGRES_URL)(
    "a set is written in one statement, and a refused owner in the middle of it stays as they are",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      const ids = [SEEDED_ID, agentId, SEEDED_OWNER_ID]
      const set = async (path: string, change: object) => {
        await sql`delete from session where user_id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
        await sql`insert into session (id, user_id, token, created_at, updated_at, expires_at) select id, id, id, now(), now(), now() + interval '1 day' from "user" where id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
        const { body } = await agent.send<Batch>("PATCH", `/api/v1/admin/users/${path}`, {
          ...change,
          ids,
        })
        // WHY: Postgres stamps each row with the transaction and the command that wrote it, so rows of one statement share both.
        const rows: { id: string; banned: boolean; role: string; write: string }[] = await sql`
          select id, role, coalesce(banned, false) as banned, xmin::text || ' ' || cmin::text as write
          from "user" where id in (${SEEDED_ID}, ${agentId}, ${SEEDED_OWNER_ID})`
        const [{ sessions }]: { sessions: number }[] =
          await sql`select count(*)::int as sessions from session where user_id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
        const [first, refused, last] = ids.map((id) => rows.find((row) => row.id === id)!)
        return {
          oneWrite: first.write === last.write,
          people: [first, refused, last].map(({ banned, role }) => [role, banned]),
          sessions,
          taken: body.data.results.map(({ ok }) => ok),
        }
      }
      try {
        await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"owner"})`
        const answers = [
          await set("role", { role: "member" }),
          await set("status", { banned: true }),
          await set("status", { banned: false }),
        ]
        const after = (banned: boolean, sessions = 2) => ({
          oneWrite: true,
          people: [
            ["member", banned],
            ["owner", false],
            ["member", banned],
          ],
          sessions,
          taken: [true, false, true],
        })
        expect(answers).toEqual([after(false), after(true, 0), after(false)])
      } finally {
        await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
        await sql.end()
      }
    },
  )

  test.skipIf(!POSTGRES_URL)(
    "two sets over the same targets asked in opposite orders both answer",
    async () => {
      await seedUser()
      const sql = await openDisposable()
      try {
        await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at, role) values (${SEEDED_OWNER_ID}, ${"Golden Owner"}, ${SEEDED_OWNER_EMAIL}, true, now(), now(), ${"user"})`
        const answers = await racing(
          sql,
          (writer) => writer`select id from "user" where id = ${SEEDED_OWNER_ID} for update`,
          () =>
            agent.send<Batch>("PATCH", "/api/v1/admin/users/role", {
              ids: [SEEDED_ID, SEEDED_OWNER_ID],
              role: "member",
            }),
          () => banSet([SEEDED_OWNER_ID, SEEDED_ID]),
        )
        expect(
          answers.map(({ body, status }) => ({ results: body.data?.results, status })),
        ).toEqual([
          {
            results: [
              { id: SEEDED_ID, ok: true },
              { id: SEEDED_OWNER_ID, ok: true },
            ],
            status: 200,
          },
          {
            results: [
              { id: SEEDED_OWNER_ID, ok: true },
              { id: SEEDED_ID, ok: true },
            ],
            status: 200,
          },
        ])
      } finally {
        await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
        await sql.end()
      }
    },
  )

  if (features.allowlist) {
    test("the allowlist takes a value, lists it, and removes it", async () => {
      const added = await agent.send("POST", "/api/v1/admin/allowlist", { value: ALLOWLIST_VALUE })
      expect(added.status).toBe(200)
      const ids = await staleRules()
      expect(ids.length).toBe(1)
      const removed = await agent.send<Batch>("DELETE", "/api/v1/admin/allowlist", { ids })
      expect(removed.status).toBe(200)
      expect(normalize({ added: added.body, removed: removed.body })).toMatchSnapshot()
    })
  }

  if (features.waitlist) {
    test("the waitlist lists a signup and removes it", async () => {
      const joined = await new Client(API).send("POST", "/api/waitlist", {
        email: WAITLIST_EMAIL,
      })
      expect(joined.status).toBe(200)
      const ids = await staleSignups()
      expect(ids.length).toBe(1)
      const removed = await agent.send<Batch>("DELETE", "/api/v1/admin/waitlist", { ids })
      expect(removed.status).toBe(200)
      expect(normalize(removed.body)).toMatchSnapshot()
    })
  }
})
