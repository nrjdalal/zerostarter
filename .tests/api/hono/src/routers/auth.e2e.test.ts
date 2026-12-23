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
  signInAsAgent,
  signOut,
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

  test("better auth answers ok", async () => {
    const { status, body } = await anonymous.json("/api/auth/ok")
    expect(status).toBe(200)
    expect(body).toEqual({ ok: true })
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
    async () => {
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
      } finally {
        await sql.end()
      }
    },
  )

  // WHY: two session writes' hooks can finish out of order, so the later one must not move last active back to its older time.
  test.skipIf(!POSTGRES_URL)("a session write older than last active leaves it", async () => {
    const sql = await openDisposable()
    try {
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
    } finally {
      await sql.end()
    }
  })

  test.skipIf(!POSTGRES_URL)("a sign-in older than a day still lists its devices", async () => {
    const sql = await openDisposable()
    try {
      const signedIn = await signInAsAgent()
      try {
        await sql`update session set created_at = now() - interval '2 days' from "user" where "user".id = session.user_id and "user".email = ${AGENT_EMAIL}`
        const { status } = await signedIn.json("/api/auth/list-sessions")
        expect(status).toBe(200)
      } finally {
        await signOut(signedIn)
      }
    } finally {
      await sql.end()
    }
  })
})
