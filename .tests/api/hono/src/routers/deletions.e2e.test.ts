import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"

import {
  DELETE_ACCOUNT_RUN_LIMIT,
  DELETE_ACCOUNT_WAIT,
} from "../../../../../packages/config/src/limits"
import { features } from "../../../../../packages/config/src/site"
import {
  AGENT_EMAIL,
  API,
  clearGolden,
  Client,
  enabled,
  openDisposable,
  POSTGRES_URL,
  racing,
  SEEDED_EMAIL,
  SEEDED_ID,
  SEEDED_OWNER_EMAIL,
  SEEDED_OWNER_ID,
  signInAs,
  signInAsAgent,
  signOut,
  waitForBlocked,
  WEB,
} from "../../../../stack"

// WHY: a delete cannot be taken back, so each refusal and each row it takes along is held against the database itself.
describe.skipIf(!enabled || !POSTGRES_URL)("deleting your own account", () => {
  let agent: Client
  let agentId = ""
  let sql: Bun.SQL

  const send = async (method: string, client: Client, body?: object) => {
    const answer = await client.send<{
      data?: { deleteAt: string | null }
      error?: { code: string; message: string }
    }>(method, "/api/deletions", body)
    const { data, error } = answer.body
    return { message: error?.message, status: answer.status, deleteAt: data?.deleteAt }
  }

  const ask = (client: Client, email = SEEDED_EMAIL) => send("POST", client, { email })
  const keep = (client: Client) => send("DELETE", client)

  // WHY: nobody is signed in on this call, as on the schedule's own.
  const finish = async () => {
    const answer = await new Client(API).send("POST", "/api/deletions/finish")
    expect(answer).toEqual({ body: { data: { message: "ok" } }, status: 200 })
  }

  const goesIn = (seconds: number, ...ids: string[]) =>
    sql`update "user" set delete_at = now() at time zone 'utc' + make_interval(secs => ${seconds}) where id in ${sql(ids)}`

  const waits = async (id: string): Promise<boolean> =>
    (await sql`select delete_at is not null as waits from "user" where id = ${id}`)[0].waits

  // WHY: the whole way of one account, with the wait taken out.
  const deleteAccount = async (client: Client, id: string) => {
    const { message, status } = await ask(client, id === agentId ? AGENT_EMAIL : SEEDED_EMAIL)
    if (status === 200) {
      await goesIn(-1, id)
      await finish()
    }
    return { message, status }
  }

  const holding = (id: string) => (writer: Bun.ReservedSQL) =>
    writer`select id from "user" where id = ${id} for update`

  const deleted = { message: undefined, status: 200 }

  const accounts = async (): Promise<string[]> =>
    (
      await sql`select id from "user" where id in (${SEEDED_ID}, ${SEEDED_OWNER_ID}) order by id`.values()
    ).flat()

  const organizations = async (): Promise<string[]> =>
    (await sql`select id from organization where id like 'golden-%' order by id`.values()).flat()

  const join = async (organizationId: string, members: Record<string, string>) => {
    await sql`insert into organization (id, name, slug, created_at) values (${organizationId}, ${`Org ${organizationId}`}, ${organizationId}, now()) on conflict do nothing`
    for (const [userId, role] of Object.entries(members)) {
      await sql`insert into member (id, organization_id, user_id, role, created_at) values (${`${organizationId}-${userId}`}, ${organizationId}, ${userId}, ${role}, now())`
    }
  }

  const raceBothOwners = async () => {
    const [one, two] = await Promise.all([signInAs(sql, SEEDED_ID), signInAs(sql, SEEDED_OWNER_ID)])
    const answers = await racing(
      sql,
      (writer) =>
        writer`select id from "user" where id in (${SEEDED_ID}, ${SEEDED_OWNER_ID}) order by id for update`,
      () => ask(one),
      () => ask(two, SEEDED_OWNER_EMAIL),
    )
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 403])
    await goesIn(-1, SEEDED_ID, SEEDED_OWNER_ID)
    await finish()
    expect(await accounts()).toHaveLength(1)
    await finish()
    expect(await accounts()).toHaveLength(1)
  }

  const signUpAgent = async () => {
    agent = await signInAsAgent()
    const user = await agent.json<{ data: { id: string } }>("/api/v1/user")
    agentId = user.body.data.id
  }

  beforeAll(async () => {
    await signUpAgent()
    sql = await openDisposable()
  })

  beforeEach(async () => {
    await clearGolden(sql)
    await sql`insert into "user" (id, name, email, email_verified, role) values (${SEEDED_ID}, 'Golden Seed', ${SEEDED_EMAIL}, true, 'user'), (${SEEDED_OWNER_ID}, 'Golden Owner', ${SEEDED_OWNER_EMAIL}, true, 'user')`
  })

  afterAll(async () => {
    try {
      await clearGolden(sql)
      await sql`update "user" set banned = false, delete_at = null, role = 'owner' where id = ${agentId}`
      await sql.end()
    } finally {
      await signOut(agent)
    }
  })

  test("the account goes with its sessions, and the activity page still names who acted", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    const other = await signInAs(sql, SEEDED_ID)
    const summary = `Unbanned ${SEEDED_ID}`
    await sql`insert into activity (id, actor_id, actor, action, summary) values ('golden-activity', ${SEEDED_ID}, ${SEEDED_EMAIL}, 'user.unban', ${summary})`
    try {
      expect(await deleteAccount(person, SEEDED_ID)).toEqual(deleted)
      expect(await accounts()).toEqual([SEEDED_OWNER_ID])
      for (const client of [person, other]) {
        const { body } = await client.json("/api/auth/get-session?disableCookieCache=true")
        expect(body).toBeNull()
      }
      const activity = await agent.json<{
        data: { events: { actorId: string | null; actor: string }[] }
      }>(`/api/v1/admin/activity?q=${encodeURIComponent(summary)}`)
      expect(activity.body.data.events).toMatchObject([{ actorId: null, actor: SEEDED_EMAIL }])
    } finally {
      await sql`delete from activity where id = 'golden-activity'`
    }
  })

  test("the last owner who can sign in is refused", async () => {
    await sql`update "user" set role = 'owner', banned = true where id = ${SEEDED_ID}`
    const { message, status } = await ask(agent, AGENT_EMAIL)
    expect(status).toBe(403)
    expect(message).toBe("Make someone else a console owner first.")
    await goesIn(-1, agentId)
    await finish()
    expect(await waits(agentId)).toBe(false)
  })

  test("an owner who waits counts as gone, for another owner's request and in the console", async () => {
    await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
    await goesIn(3600, SEEDED_ID)
    const last = "Make someone else a console owner first."
    expect(await ask(agent, AGENT_EMAIL)).toEqual({
      message: last,
      status: 403,
      deleteAt: undefined,
    })
    const waiting = await signInAs(sql, SEEDED_ID)
    for (const [path, change] of [
      ["role", { role: "user" }],
      ["status", { banned: true }],
    ] as const) {
      const { body } = await waiting.send<{ data: { results: { ok: boolean }[] } }>(
        "PATCH",
        `/api/v1/admin/users/${path}`,
        { ids: [agentId], ...change },
      )
      expect(body.data.results.map(({ ok }) => ok)).toEqual([false])
    }
  })

  test("of the last two owners at once, one stays", async () => {
    await sql`update "user" set role = 'user' where id = ${agentId}`
    await sql`update "user" set role = 'owner' where id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
    try {
      await raceBothOwners()
    } finally {
      await sql`update "user" set role = 'owner' where id = ${agentId}`
    }
  })

  if (features.organizations) {
    test("an organization with no one else goes, and one with another owner stays", async () => {
      await join("golden-alone", { [SEEDED_ID]: "owner" })
      await join("golden-joined", { [SEEDED_ID]: "member", [SEEDED_OWNER_ID]: "owner" })
      await join("golden-shared", { [SEEDED_ID]: "owner", [SEEDED_OWNER_ID]: "admin,owner" })
      expect(await deleteAccount(await signInAs(sql, SEEDED_ID), SEEDED_ID)).toEqual(deleted)
      expect(await organizations()).toEqual(["golden-joined", "golden-shared"])
    })

    test("the only owner of an organization with other members is refused, with its name", async () => {
      await join("golden-alone", { [SEEDED_ID]: "owner" })
      await join("golden-led", { [SEEDED_ID]: "admin,owner", [SEEDED_OWNER_ID]: "admin" })
      const { message, status } = await deleteAccount(await signInAs(sql, SEEDED_ID), SEEDED_ID)
      expect(status).toBe(403)
      expect(message).toBe("You are the only owner of Org golden-led.")
      await goesIn(-1, SEEDED_ID)
      await finish()
      expect(await waits(SEEDED_ID)).toBe(false)
      expect(await organizations()).toEqual(["golden-alone", "golden-led"])
      expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    })

    test("the other owner of an organization is one who can sign in", async () => {
      await join("golden-led", { [SEEDED_ID]: "owner", [SEEDED_OWNER_ID]: "owner" })
      await sql`update "user" set banned = true where id = ${SEEDED_OWNER_ID}`
      const person = await signInAs(sql, SEEDED_ID)
      const { message, status } = await deleteAccount(person, SEEDED_ID)
      expect(status).toBe(403)
      expect(message).toContain("Org golden-led")
      expect(await organizations()).toEqual(["golden-led"])
      expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
      await join("golden-led", { [agentId]: "owner" })
      await sql`update "user" set banned = null where id = ${agentId}`
      expect(await deleteAccount(person, SEEDED_ID)).toEqual(deleted)
      expect(await organizations()).toEqual(["golden-led"])
    })

    test("an organization of one stays when a member joins at the same moment", async () => {
      await join("golden-alone", { [SEEDED_ID]: "owner" })
      await goesIn(-1, SEEDED_ID)
      await racing(
        sql,
        (writer) =>
          writer`insert into member (id, organization_id, user_id, role, created_at) values ('golden-joins', 'golden-alone', ${SEEDED_OWNER_ID}, 'member', now())`,
        finish,
      )
      expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
      expect(await organizations()).toEqual(["golden-alone"])
    })

    test("of an organization's last two owners at once, one stays", async () => {
      await join("golden-led", {
        [agentId]: "member",
        [SEEDED_ID]: "owner",
        [SEEDED_OWNER_ID]: "owner",
      })
      await raceBothOwners()
    })

    test("a team counts one seat less", async () => {
      await join("golden-shared", { [SEEDED_ID]: "member", [SEEDED_OWNER_ID]: "owner" })
      await sql`insert into team (id, name, organization_id, member_count, created_at) values ('golden-team', 'Golden Team', 'golden-shared', 2, now())`
      await sql`insert into team_member (id, team_id, user_id) values ('golden-seat-1', 'golden-team', ${SEEDED_ID}), ('golden-seat-2', 'golden-team', ${SEEDED_OWNER_ID})`
      expect(await deleteAccount(await signInAs(sql, SEEDED_ID), SEEDED_ID)).toEqual(deleted)
      const [team] = await sql`select member_count from team where id = 'golden-team'`
      expect(team.member_count).toBe(1)
    })
  }

  // WHY: a renewal moves updated_at to now and leaves created_at, and only the second one says when the person signed in.
  test("a sign-in older than a day is refused, though the session was renewed", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    const age = (hours: number) =>
      sql`update session set created_at = now() at time zone 'utc' - make_interval(hours => ${hours}), updated_at = now() at time zone 'utc' where user_id = ${SEEDED_ID}`
    await age(25)
    const { message, status } = await deleteAccount(person, SEEDED_ID)
    expect(status).toBe(403)
    expect(message).toBe("Sign in again to delete your account.")
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    await age(23)
    expect(await deleteAccount(person, SEEDED_ID)).toEqual(deleted)
  })

  test("a banned person is refused, so a new sign-up cannot clear the ban", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    await sql`update "user" set banned = true where id = ${SEEDED_ID}`
    const { message, status } = await ask(person)
    expect(status).toBe(403)
    expect(message).toBe("A blocked account can't be deleted.")
    // WHY: an older version of the API bans and leaves the time as it is.
    await goesIn(-1, SEEDED_ID)
    await finish()
    expect(await waits(SEEDED_ID)).toBe(false)
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
  })

  test("a request waits for its time, a second one keeps the first time, and Keep my account ends it", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    const session = async () =>
      (await person.json<{ user: { deleteAt: string | null } }>("/api/auth/get-session")).body.user
        .deleteAt
    expect(await session()).toBeNull()
    const start = Date.now()
    const { deleteAt } = await ask(person)
    const wait = new Date(deleteAt!).getTime() - start
    expect(wait).toBeGreaterThanOrEqual(DELETE_ACCOUNT_WAIT)
    expect(wait).toBeLessThan(DELETE_ACCOUNT_WAIT + 5000)
    expect(await session()).toBe(deleteAt!)
    expect((await ask(person)).deleteAt).toBe(deleteAt!)
    await finish()
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    expect(await keep(person)).toEqual({ message: undefined, status: 200, deleteAt: null })
    expect(await session()).toBeNull()
    expect(await waits(SEEDED_ID)).toBe(false)
  })

  test("a request with another email is refused", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    const other = { message: "Type your own email address.", status: 403, deleteAt: undefined }
    for (const email of ["", SEEDED_OWNER_EMAIL, `${SEEDED_EMAIL}.example`]) {
      expect(await ask(person, email)).toEqual(other)
    }
    for (const body of [undefined, {}, { email: null }, { email: [SEEDED_EMAIL] }]) {
      expect((await send("POST", person, body)).status).toBe(400)
    }
    // WHY: the email counts before every other answer.
    await sql`delete from "user" where id = ${SEEDED_OWNER_ID}`
    await sql`update "user" set email = ${SEEDED_OWNER_EMAIL}, banned = true where id = ${SEEDED_ID}`
    expect(await ask(person)).toEqual(other)
    await sql`update "user" set banned = false where id = ${SEEDED_ID}`
    await sql`update session set created_at = now() - interval '2 days' where user_id = ${SEEDED_ID}`
    expect(await ask(person)).toEqual(other)
    expect(await waits(SEEDED_ID)).toBe(false)
    await sql`update session set created_at = now() at time zone 'utc' where user_id = ${SEEDED_ID}`
    expect((await ask(person, ` ${SEEDED_OWNER_EMAIL.toUpperCase()} `)).status).toBe(200)
    expect(await waits(SEEDED_ID)).toBe(true)
  })

  test("the two routes take requests from the app's own pages", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    for (const method of ["DELETE", "POST"]) {
      if (method === "DELETE") await goesIn(3600, SEEDED_ID)
      else await sql`update "user" set delete_at = null where id = ${SEEDED_ID}`
      const before = await waits(SEEDED_ID)
      for (const origin of [
        undefined,
        "null",
        "https://example.com",
        "http://other.localhost:3000",
      ]) {
        const headers = new Headers({ "content-type": "application/json" })
        if (origin) headers.set("origin", origin)
        const { status } = await person.json("/api/deletions", {
          body: JSON.stringify({ email: SEEDED_EMAIL }),
          headers,
          method,
        })
        expect({ method, origin, status }).toEqual({ method, origin, status: 403 })
        expect(await waits(SEEDED_ID)).toBe(before)
      }
      expect((await send(method, person, { email: SEEDED_EMAIL })).status).toBe(200)
      expect(await waits(SEEDED_ID)).toBe(!before)
    }
  })

  test("nobody else's answer holds the time, and the console's list does", async () => {
    await join("golden-shared", { [SEEDED_ID]: "member", [SEEDED_OWNER_ID]: "owner" })
    await sql`insert into invitation (id, inviter_id, organization_id, email, role, expires_at) values ('golden-sent', ${SEEDED_ID}, 'golden-shared', ${AGENT_EMAIL}, 'member', now() + interval '1 day')`
    await goesIn(3600, SEEDED_ID)
    const other = await signInAs(sql, SEEDED_OWNER_ID)
    const organization = "organizationId=golden-shared"
    for (const [client, path, holds] of [
      [other, `/api/auth/organization/list-members?${organization}`, SEEDED_EMAIL],
      [other, `/api/auth/organization/get-full-organization?${organization}`, SEEDED_EMAIL],
      [other, `/api/auth/organization/list-invitations?${organization}`, "golden-sent"],
      [agent, "/api/auth/organization/get-invitation?id=golden-sent", SEEDED_EMAIL],
      [agent, "/api/auth/organization/list-user-invitations", "golden-sent"],
    ] as const) {
      if (!features.organizations) break
      const text = await (await client.fetch(path)).text()
      expect(text).toContain(holds)
      expect(text).not.toMatch(/delete_?at/i)
    }
    const { body } = await agent.json<{ data: { users: { deleteAt: string | null }[] } }>(
      `/api/v1/admin/users?q=${SEEDED_EMAIL}`,
    )
    expect(body.data.users.map(({ deleteAt }) => typeof deleteAt)).toEqual(["string"])
  })

  test("at its time the account is closed at every gate, before any run", async () => {
    await sql`update "user" set role = 'owner' where id = ${SEEDED_ID}`
    const person = await signInAs(sql, SEEDED_ID)
    const held = await sql.reserve()
    try {
      // WHY: this is the lock of a run, so no run comes between.
      await held`select pg_advisory_lock(hashtext('finish-deletions'))`
      await goesIn(2, SEEDED_ID)
      // WHY: the session cookie is written while the account is open, so it is a warm one.
      await person.json("/api/auth/get-session?disableCookieCache=true")
      expect((await person.json("/api/v1/user")).status).toBe(200)
      await Bun.sleep(2100)
      const before = await sql`select * from "user" where id = ${SEEDED_ID}`
      for (const [method, path, body] of [
        ["GET", "/api/v1/user"],
        ["GET", "/api/v1/sessions"],
        ["DELETE", "/api/v1/sessions", { id: "golden-session" }],
        ["GET", "/api/v1/admin/users"],
        ["GET", "/api/auth/list-sessions"],
        // WHY: with organizations off, these answer 404 to everybody.
        ...(features.organizations
          ? ([
              ["GET", "/api/auth/organization/list"],
              ["POST", "/api/auth/organization/create", { name: "Golden New", slug: "golden-new" }],
            ] as const)
          : []),
        ["POST", "/api/auth/update-user", { name: "Golden New" }],
        ["POST", "/api/deletions", { email: SEEDED_EMAIL }],
        ["DELETE", "/api/deletions"],
      ] as const) {
        const { status } = await person.send(method, path, body)
        expect([path, status]).toEqual([path, 401])
      }
      expect(await (await person.fetch(`${WEB}/console/users`)).text()).not.toContain(SEEDED_EMAIL)
      for (const path of ["/dashboard", "/dashboard/user/settings"]) {
        expect(await (await person.fetch(`${WEB}${path}`)).text()).toContain("ACCOUNT_DELETED")
      }
      await finish()
      expect(await sql`select * from "user" where id = ${SEEDED_ID}`).toEqual(before)
      expect((await person.send("POST", "/api/auth/sign-out", {})).status).toBe(200)
    } finally {
      await held`select pg_advisory_unlock(hashtext('finish-deletions'))`
      held.release()
    }
    await finish()
    expect(await accounts()).toEqual([SEEDED_OWNER_ID])
  })

  test("a sign-in to a closed account finishes it and is refused, and the next one starts anew", async () => {
    await sql`update "user" set role = 'owner' where id = ${SEEDED_OWNER_ID}`
    await goesIn(-1, agentId)
    await expect(signInAsAgent()).rejects.toThrow("This account was deleted.")
    const old = agentId
    await signUpAgent()
    expect(agentId).not.toBe(old)
  })

  const ban = (banned: boolean) => () =>
    agent.send("PATCH", "/api/v1/admin/users/status", { banned, ids: [SEEDED_ID] })

  test("a ban just before a run keeps the account, and after an unban nothing happens", async () => {
    await goesIn(-1, SEEDED_ID)
    await racing<unknown>(sql, holding(SEEDED_ID), ban(true), finish)
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    expect(await waits(SEEDED_ID)).toBe(false)
    await ban(false)()
    await finish()
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
  })

  test("a ban just after a run finds no account", async () => {
    await goesIn(-1, SEEDED_ID)
    await racing<unknown>(sql, holding(SEEDED_ID), finish, ban(true))
    expect(await accounts()).toEqual([SEEDED_OWNER_ID])
  })

  test("a ban ends a request, and an unban of someone who is not banned leaves it", async () => {
    await goesIn(3600, SEEDED_ID)
    await ban(false)()
    expect(await waits(SEEDED_ID)).toBe(true)
    await ban(true)()
    expect(await waits(SEEDED_ID)).toBe(false)
  })

  test("Keep my account in the last second counts, though a run already waits for the account", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    await goesIn(2, SEEDED_ID)
    const [kept] = await racing<unknown>(
      sql,
      holding(SEEDED_ID),
      () => keep(person),
      async () => {
        await Bun.sleep(2100)
        await finish()
      },
    )
    expect(kept).toEqual({ message: undefined, status: 200, deleteAt: null })
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    expect(await waits(SEEDED_ID)).toBe(false)
  })

  test("Keep my account a moment too late is refused, and the account stays closed", async () => {
    const person = await signInAs(sql, SEEDED_ID)
    await goesIn(3600, SEEDED_ID)
    // WHY: the call reads an open account, then waits for the row, and its time passes in between.
    const late = await sql.begin(async (writer) => {
      await writer`update "user" set delete_at = now() at time zone 'utc' - interval '1 second' where id = ${SEEDED_ID}`
      const answer = keep(person)
      await waitForBlocked(sql, 1)
      return { answer }
    })
    expect(await late.answer).toEqual({
      message: "This account was deleted.",
      status: 403,
      deleteAt: undefined,
    })
    expect(await waits(SEEDED_ID)).toBe(true)
  })

  test("a second run at the same moment does nothing, and a run that dies leaves nothing locked", async () => {
    await goesIn(-1, SEEDED_ID)
    await sql.begin(async (writer) => {
      await writer`select id from "user" where id = ${SEEDED_ID} for update`
      const first = finish()
      await waitForBlocked(sql, 1)
      await finish()
      await waitForBlocked(sql, 1)
      await sql`select pg_terminate_backend(pid) from pg_stat_activity where cardinality(pg_blocking_pids(pid)) > 0 or pid in (select pid from pg_locks where locktype = 'advisory')`
      await first
    })
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
    await finish()
    expect(await accounts()).toEqual([SEEDED_OWNER_ID])
  })

  test("an account that fails goes to the end of the line, and the next one still goes", async () => {
    await sql`create table golden_block (user_id text references "user" (id))`
    try {
      await sql`insert into golden_block values (${SEEDED_ID})`
      await goesIn(-60, SEEDED_ID)
      await goesIn(-30, SEEDED_OWNER_ID)
      await finish()
      expect(await accounts()).toEqual([SEEDED_ID])
      const [{ late }] =
        await sql`select now() at time zone 'utc' - delete_at < interval '20 seconds' as late from "user" where id = ${SEEDED_ID}`
      expect(late).toBe(true)
    } finally {
      await sql`drop table golden_block`
    }
    await finish()
    expect(await accounts()).toEqual([])
  })

  test("a run stops at its limit, and the next run takes the rest", async () => {
    const left = async () =>
      (await sql`select id from "user" where id like 'golden-many-%'`.values()).flat()
    try {
      await sql`insert into "user" (id, name, email, email_verified, delete_at) select 'golden-many-' || n, 'Golden', 'golden.many.' || n || '@example.com', true, now() at time zone 'utc' - make_interval(secs => 1000 - n) from generate_series(1, ${DELETE_ACCOUNT_RUN_LIMIT + 1}::int) n`
      await finish()
      expect(await left()).toEqual([`golden-many-${DELETE_ACCOUNT_RUN_LIMIT + 1}`])
      await finish()
      expect(await left()).toEqual([])
    } finally {
      await sql`delete from "user" where id like 'golden-many-%'`
    }
  })

  test("an admin acting as someone cannot delete or keep that account", async () => {
    const { message, status } = await ask(await signInAs(sql, SEEDED_ID, agentId))
    expect(status).toBe(403)
    expect(message).toBe("Only this person can delete their account.")
    await goesIn(3600, SEEDED_ID)
    expect(await keep(await signInAs(sql, SEEDED_ID, agentId))).toEqual({
      message: "Only this person can keep their account.",
      status: 403,
      deleteAt: undefined,
    })
    expect(await waits(SEEDED_ID)).toBe(true)
    expect(await accounts()).toEqual([SEEDED_OWNER_ID, SEEDED_ID])
  })

  if (features.allowlist) {
    // WHY: only the agent can sign in, so the agent is the person here, and its new sign-up is the row a provider's sign-in would write.
    test.each([
      {
        name: "a person whom an admin set to user stays user",
        expected: "user",
        roles: ["user"],
        stored: AGENT_EMAIL,
      },
      {
        name: "the case of the stored address makes no difference",
        expected: "user",
        roles: ["user"],
        stored: "Agent@Local.Host",
      },
      {
        name: "a person promoted again afterwards is lifted by the rule",
        expected: "member",
        roles: ["user", "member"],
        stored: AGENT_EMAIL,
      },
    ])("after a delete and a new sign-up, $name", async ({ expected, roles, stored }) => {
      await sql`update "user" set role = 'owner' where id = ${SEEDED_OWNER_ID}`
      await sql`insert into allowlist (id, value) values ('golden-rule', ${AGENT_EMAIL})`
      try {
        const owner = await signInAs(sql, SEEDED_OWNER_ID)
        await sql`update "user" set email = ${stored} where id = ${agentId}`
        for (const role of roles) {
          const { status } = await owner.send("PATCH", "/api/v1/admin/users/role", {
            ids: [agentId],
            role,
          })
          expect(status).toBe(200)
        }
        expect(await deleteAccount(agent, agentId)).toEqual(deleted)
        await sql`insert into "user" (id, name, email, email_verified) values ('golden-again', 'Agent', ${AGENT_EMAIL}, true)`
        await signInAsAgent()
        const [again] =
          await sql`select coalesce(role, 'user') as role from "user" where id = 'golden-again'`
        expect(again.role).toBe(expected)
      } finally {
        await sql`delete from allowlist where id = 'golden-rule'`
        await sql`delete from "user" where id in ('golden-again', ${agentId})`
        await signUpAgent()
      }
    })
  }
})
