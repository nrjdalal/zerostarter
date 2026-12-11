import { describe, expect, test } from "bun:test"

import { enabled, WEB, withAgent } from "../../../../../stack"

const ORG_SLUG = "restore-org"

describe.skipIf(!enabled)("web/next/src/lib/auth/dashboard.ts", () => {
  test("a typed-URL load restores the saved organization", async () => {
    await withAgent(async (agent) => {
      const { body: organizations } = await agent.json<{ id: string; slug: string }[]>(
        "/api/auth/organization/list",
      )
      for (const org of organizations) {
        if (org.slug === ORG_SLUG) {
          await agent.send("POST", "/api/auth/organization/delete", { organizationId: org.id })
        }
      }
      const created = await agent.send<{ id: string }>("POST", "/api/auth/organization/create", {
        name: "Restore Org",
        keepCurrentActiveOrganization: true,
        slug: ORG_SLUG,
      })
      expect(created.status).toBe(200)
      const organizationId = created.body.id
      try {
        const user = await agent.json<{ data: { id: string } }>("/api/v1/user")
        agent.cookies.set(`last-active-org_${user.body.data.id}`, organizationId)

        const response = await agent.fetch(`${WEB}/dashboard`)
        expect(response.status).toBe(200)
        await response.text()

        const session = await agent.json<{ session: { activeOrganizationId: string | null } }>(
          "/api/auth/get-session?disableCookieCache=true",
        )
        expect(session.body.session.activeOrganizationId).toBe(organizationId)
      } finally {
        await agent.send("POST", "/api/auth/organization/delete", { organizationId })
      }
    })
  })
})
