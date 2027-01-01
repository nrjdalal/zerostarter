import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"

import { features } from "../../../../../packages/config/src/site"
import {
  AGENT_EMAIL,
  API,
  clearGolden,
  Client,
  enabled,
  normalize,
  openDisposable,
  POSTGRES_URL,
  SEEDED_EMAIL,
  SEEDED_ID,
  SEEDED_OWNER_EMAIL,
  SEEDED_OWNER_ID,
  signInAs,
  signInAsAgent,
  signOut,
  WEB,
  withSql,
} from "../../../../stack"

// Better Auth as mounted by api/hono/src/routers/auth.ts on a running stack: the router's own providers list and session read, then the organization plugin's own endpoints: an organization is created, made active, and read back whole; a team counts its seats as a member comes and goes (the member_count and membership_key columns 1.7 added); the organization is deleted with its team; and, when E2E_POSTGRES_URL names the database, a sign-in and a refresh stamp the account's last active. Golden after normalize(). Re-runnable: a golden-org left by a run that died is removed first, and the session is ended at the end.

type Stamps = { last_active_at: Date | null; updated_at: Date }

type Organization = {
  id: string
  slug: string
  teams: { id: string; memberCount: number; name: string }[]
}

const ORG_SLUG = "golden-org"

describe.skipIf(!enabled)("api/hono/src/routers/auth.ts", () => {
  const anonymous = new Client(API)
  let agent: Client
  let agentId = ""
  let organizationId = ""
  let teamId = ""

  const fullOrganization = async () => {
    const { body } = await agent.json<Organization>(
      `/api/auth/organization/get-full-organization?organizationId=${organizationId}`,
    )
    return body
  }

  beforeAll(async () => {
    agent = await signInAsAgent()
    const user = await agent.json<{ data: { id: string } }>("/api/v1/user")
    agentId = user.body.data.id
    if (!features.organizations) return
    const { body: organizations } = await agent.json<{ id: string; slug: string }[]>(
      "/api/auth/organization/list",
    )
    for (const org of organizations) {
      if (org.slug === ORG_SLUG) {
        await agent.send("POST", "/api/auth/organization/delete", { organizationId: org.id })
      }
    }
  })

  afterAll(async () => {
    try {
      if (organizationId) {
        await agent.send("POST", "/api/auth/organization/delete", { organizationId })
      }
    } finally {
      await signOut(agent)
    }
  })

  test("the providers list names the agent on a local stage", async () => {
    const { status, body } = await anonymous.json<{ data: { providers: string[] } }>(
      "/api/auth/providers",
    )
    expect(status).toBe(200)
    expect(body.data.providers).toContain("agent")
    expect(body).toMatchSnapshot()
  })

  test("the session read is empty for a visitor and whole for the agent", async () => {
    const visitor = await anonymous.json("/api/auth/get-session")
    const signedIn = await agent.json("/api/auth/get-session")
    expect(visitor.status).toBe(200)
    expect(visitor.body).toBeNull()
    expect(signedIn.status).toBe(200)
    expect(normalize(signedIn.body)).toMatchSnapshot()
  })

  if (features.organizations) {
    test("an organization is created, made active, and read back whole", async () => {
      const created = await agent.send<{ id: string; slug: string }>(
        "POST",
        "/api/auth/organization/create",
        { name: "Golden Org", slug: ORG_SLUG },
      )
      expect(created.status).toBe(200)
      organizationId = created.body.id
      const active = await agent.send("POST", "/api/auth/organization/set-active", {
        organizationId,
      })
      expect(active.status).toBe(200)
      const full = await fullOrganization()
      expect(full.slug).toBe(ORG_SLUG)
      expect(normalize(full)).toMatchSnapshot()
    })

    test("a team counts its seats as a member comes and goes", async () => {
      const created = await agent.send<{ id: string }>(
        "POST",
        "/api/auth/organization/create-team",
        {
          organizationId,
          name: "Golden Team",
        },
      )
      expect(created.status).toBe(200)
      teamId = created.body.id
      const seats = async () => {
        const team = (await fullOrganization()).teams.find((t) => t.id === teamId)
        return team ? team.memberCount : -1
      }
      expect(await seats()).toBe(0)
      const added = await agent.send("POST", "/api/auth/organization/add-team-member", {
        teamId,
        userId: agentId,
      })
      expect(added.status).toBe(200)
      expect(await seats()).toBe(1)
      const removed = await agent.send("POST", "/api/auth/organization/remove-team-member", {
        teamId,
        userId: agentId,
      })
      expect(removed.status).toBe(200)
      expect(await seats()).toBe(0)
      expect(normalize({ added: added.body, removed: removed.body })).toMatchSnapshot()
    })

    test("the organization is deleted with its team", async () => {
      const deleted = await agent.send("POST", "/api/auth/organization/delete", { organizationId })
      expect(deleted.status).toBe(200)
      organizationId = ""
      const { body: organizations } = await agent.json<{ slug: string }[]>(
        "/api/auth/organization/list",
      )
      expect(organizations.some((o) => o.slug === ORG_SLUG)).toBe(false)
    })
  }

  // WHY: only when E2E_POSTGRES_URL names the database, since no route reads last_active_at or updated_at back.
  test.skipIf(!POSTGRES_URL)(
    "a sign-in and a refresh stamp last active, and a sign-out keeps it",
    () =>
      withSql(async (sql) => {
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

        const signedIn = await signInAsAgent()
        let refreshed: Stamps
        try {
          expect((await stamps()).last_active_at).toEqual(await newestSession())

          // WHY: the agent sign-in route rewrites the account itself, so updated_at is held across a refresh, where the stamp is the only write to user.
          await sql`update "user" set last_active_at = null, updated_at = now() - interval '1 day' where email = ${AGENT_EMAIL}`
          const before = await stamps()
          // WHY: a session refreshes once it is a day into its week, so moving its expiry an hour out makes the next uncached read refresh it.
          await sql`update session set expires_at = now() + interval '1 hour' from "user" where "user".id = session.user_id and "user".email = ${AGENT_EMAIL}`
          const { status } = await signedIn.json("/api/auth/get-session?disableCookieCache=true")
          expect(status).toBe(200)
          refreshed = await stamps()
          expect(refreshed.last_active_at).toEqual(await newestSession())
          expect(refreshed.updated_at).toEqual(before.updated_at)
        } finally {
          await signOut(signedIn)
        }
        expect((await stamps()).last_active_at).toEqual(refreshed.last_active_at)
      }),
  )

  // WHY: two session writes' hooks can finish out of order, so the later one must not move last active back to its older time.
  test.skipIf(!POSTGRES_URL)("a session write older than last active leaves it", () =>
    withSql(async (sql) => {
      const lastActive = async () =>
        ((await sql`select last_active_at from "user" where email = ${AGENT_EMAIL}`) as Stamps[])[0]
          .last_active_at
      const kept = await lastActive()
      await sql`update "user" set last_active_at = now() + interval '1 day' where email = ${AGENT_EMAIL}`
      const newer = await lastActive()
      try {
        const signedIn = await signInAsAgent()
        await signOut(signedIn)
        expect(await lastActive()).toEqual(newer)
      } finally {
        await sql`update "user" set last_active_at = ${kept} where email = ${AGENT_EMAIL}`
      }
    }),
  )

  test.skipIf(!POSTGRES_URL)("a sign-in older than a day still lists its devices", () =>
    withSql(async (sql) => {
      const signedIn = await signInAsAgent()
      try {
        await sql`update session set created_at = now() - interval '2 days' from "user" where "user".id = session.user_id and "user".email = ${AGENT_EMAIL}`
        const { status } = await signedIn.json("/api/auth/list-sessions")
        expect(status).toBe(200)
      } finally {
        await signOut(signedIn)
      }
    }),
  )
})

describe.skipIf(!enabled || !POSTGRES_URL)(
  "a change to an account reads the session from the database",
  () => {
    let device: Client
    let live: Client
    let sql: Bun.SQL

    const signedIn = async () => {
      const client = await signInAs(sql, SEEDED_ID)
      await sql`update session set active_organization_id = 'golden-led' where user_id = ${SEEDED_ID}`
      await client.json("/api/auth/get-session?disableCookieCache=true")
      return client
    }

    const rows = () =>
      Promise.all(
        [
          "account",
          "invitation",
          "member",
          "organization",
          "session",
          "team",
          "team_member",
          "user",
          "verification",
        ].map((table) => sql`select * from ${sql(table)} order by id`),
      )

    beforeAll(async () => {
      sql = await openDisposable()
    })

    beforeEach(async () => {
      await clearGolden(sql)
      await sql`insert into "user" (id, name, email, email_verified, image, role) values (${SEEDED_ID}, 'Golden Seed', ${SEEDED_EMAIL}, true, ${"a".repeat(3000)}, 'user'), (${SEEDED_OWNER_ID}, 'Golden Owner', ${SEEDED_OWNER_EMAIL}, true, null, 'user')`
      await sql`insert into account (id, account_id, provider_id, user_id, updated_at) values ('golden-github', 'golden', 'github', ${SEEDED_ID}, now()), ('golden-google', 'golden', 'google', ${SEEDED_ID}, now())`
      await sql`insert into organization (id, name, slug, created_at) values ('golden-led', 'Golden Led', 'golden-led', now()), ('golden-other', 'Golden Other', 'golden-other', now())`
      await sql`insert into member (id, organization_id, user_id, role, created_at) values ('golden-1', 'golden-led', ${SEEDED_ID}, 'owner', now()), ('golden-2', 'golden-led', ${SEEDED_OWNER_ID}, 'owner', now()), ('golden-3', 'golden-other', ${SEEDED_OWNER_ID}, 'owner', now())`
      await sql`insert into team (id, name, organization_id, member_count, created_at) values ('golden-team', 'Golden Team', 'golden-led', 1, now()), ('golden-spare', 'Golden Spare', 'golden-led', 0, now())`
      await sql`insert into team_member (id, team_id, user_id) values ('golden-seat', 'golden-team', ${SEEDED_ID})`
      await sql`insert into invitation (id, inviter_id, organization_id, email, role, expires_at) values ('golden-got', ${SEEDED_OWNER_ID}, 'golden-other', ${SEEDED_EMAIL}, 'member', now() + interval '1 day'), ('golden-sent', ${SEEDED_ID}, 'golden-led', 'golden.guest@example.com', 'member', now() + interval '1 day')`
      device = await signedIn()
      live = await signedIn()
      await live.send("POST", "/api/auth/revoke-other-sessions", {})
      await sql`insert into session (id, token, user_id, expires_at, updated_at) values ('golden-session', 'golden-token', ${SEEDED_ID}, now() + interval '1 day', now())`
    })

    afterAll(async () => {
      await clearGolden(sql)
      await sql.end()
    })

    test.each<[string, object]>([
      ["/link-social", { callbackURL: WEB, provider: "github" }],
      ["/revoke-other-sessions", {}],
      ["/revoke-session", { token: "golden-token" }],
      ["/revoke-sessions", {}],
      ["/unlink-account", { accountId: "golden-github", providerId: "github" }],
      ["/update-user", { name: "Golden New" }],
      ...(features.organizations
        ? ([
            ["/organization/accept-invitation", { invitationId: "golden-got" }],
            [
              "/organization/add-team-member",
              { organizationId: "golden-led", teamId: "golden-team", userId: SEEDED_OWNER_ID },
            ],
            ["/organization/cancel-invitation", { invitationId: "golden-sent" }],
            ["/organization/create", { name: "Golden New", slug: "golden-new" }],
            ["/organization/create-team", { organizationId: "golden-led", name: "Golden New" }],
            ["/organization/delete", { organizationId: "golden-led" }],
            [
              "/organization/invite-member",
              { organizationId: "golden-led", email: "new@example.com", role: "member" },
            ],
            ["/organization/leave", { organizationId: "golden-led" }],
            ["/organization/reject-invitation", { invitationId: "golden-got" }],
            [
              "/organization/remove-member",
              { organizationId: "golden-led", memberIdOrEmail: "golden-2" },
            ],
            ["/organization/remove-team", { organizationId: "golden-led", teamId: "golden-spare" }],
            [
              "/organization/remove-team-member",
              { organizationId: "golden-led", teamId: "golden-team", userId: SEEDED_ID },
            ],
            ["/organization/set-active", { organizationId: null }],
            ["/organization/set-active-team", { teamId: "golden-team" }],
            [
              "/organization/update",
              { organizationId: "golden-led", data: { name: "Golden New" } },
            ],
            [
              "/organization/update-member-role",
              { memberId: "golden-2", organizationId: "golden-led", role: "member" },
            ],
            ["/organization/update-team", { teamId: "golden-team", data: { name: "Golden New" } }],
          ] satisfies [string, object][])
        : []),
    ])("%s", async (path, body) => {
      const cookies = [...device.cookies]
      const before = await rows()
      expect((await device.send("POST", `/api/auth${path}`, body)).status).toBe(401)
      expect(cookies).toEqual(expect.arrayContaining([...device.cookies]))
      expect(await rows()).toEqual(before)
      expect((await live.send("POST", `/api/auth${path}`, body)).status).toBe(200)
      expect(await rows()).not.toEqual(before)
    })

    // WHY: an account goes by a request that waits, so the library's own route, which deletes at once, stays off.
    test("/delete-user is no route", async () => {
      const before = await rows()
      expect((await live.send("POST", "/api/auth/delete-user", {})).status).toBe(404)
      expect(await rows()).toEqual(before)
    })

    test("/list-sessions", async () => {
      expect((await device.json("/api/auth/list-sessions")).status).toBe(401)
      const { body } = await live.json<{ token: string }[]>("/api/auth/list-sessions")
      expect(body.map(({ token }) => token)).toContain("golden-token")
    })

    test("Log out others logs out every other device of the person alone", async () => {
      const tokens = async (id: string): Promise<string[]> =>
        (await sql`select token from session where user_id = ${id} order by id`).map(
          ({ token }: { token: string }) => token,
        )
      const current = (await tokens(SEEDED_ID)).filter((token) => token !== "golden-token")
      expect(current).toHaveLength(1)
      await sql`insert into session (id, token, user_id, expires_at, updated_at) select 'golden-' || "user".id || n, 'golden-' || "user".id || n, "user".id, now() + interval '1 day', now() from "user", generate_series(1, 250) n where "user".id in (${SEEDED_ID}, ${SEEDED_OWNER_ID})`
      const others = await tokens(SEEDED_OWNER_ID)
      expect(others).toHaveLength(250)
      expect((await live.send("POST", "/api/auth/revoke-other-sessions", {})).status).toBe(200)
      expect(await tokens(SEEDED_ID)).toEqual(current)
      expect(await tokens(SEEDED_OWNER_ID)).toEqual(others)
    })

    test("/update-user and /get-session", async () => {
      for (const image of [null, "https://avatars.githubusercontent.com/".padEnd(3000, "a")]) {
        await live.send("POST", "/api/auth/update-user", { image })
        const { body } = await live.json<{ user: { image: string | null } }>(
          "/api/auth/get-session",
        )
        expect(body.user.image).toBe(image)
      }
    })

    test("/sign-in/social with no cookie", async () => {
      const { status } = await new Client(API).json("/api/auth/sign-in/social", {
        body: JSON.stringify({ provider: "github" }),
        headers: { "content-type": "application/json" },
        method: "POST",
      })
      expect(status).toBe(200)
    })

    test("/sign-in/social and /sign-out", async () => {
      const social = await device.send<{ url: string }>("POST", "/api/auth/sign-in/social", {
        callbackURL: WEB,
        provider: "github",
      })
      expect(social.status).toBe(200)
      expect(social.body.url).toContain("https://github.com/")
      expect((await device.send("POST", "/api/auth/sign-out", {})).status).toBe(200)
      expect([...device.cookies.keys()].filter((name) => name.includes("session"))).toEqual([])
    })
  },
)
