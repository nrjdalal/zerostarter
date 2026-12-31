import { auth } from "@packages/auth"
import { site } from "@packages/config/site"
import { db, logError, recordActivity, roleChangeSummary, user as userTable } from "@packages/db"
import { env } from "@packages/env/api-hono"
import { ACCOUNT_BLOCKED, ACCOUNT_DELETED } from "@packages/shared/errors"
import { isAPIError } from "better-auth/api"
import { makeSignature } from "better-auth/crypto"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { setCookie } from "hono/cookie"

import { agentSignInEnabled } from "@/lib/agent-signin"
import { ApiError } from "@/lib/error"
import { requireFeature } from "@/middlewares"

const AGENT_EMAIL = site.agent.email
const AGENT_NAME = site.agent.name

export const agentsRouter = new Hono()
  .use(requireFeature(agentSignInEnabled))
  .post("/sign-in-as", async (c) => {
    const fail = (message: string): never => {
      throw new ApiError(500, "AGENT_LOGIN_FAILED", message)
    }

    const origin = c.req.header("origin")
    if (!origin) throw new ApiError(403, "FORBIDDEN", "missing Origin header")
    if (!env.HONO_TRUSTED_ORIGINS.includes(origin)) {
      throw new ApiError(403, "FORBIDDEN", "untrusted Origin")
    }
    const dashboardUrl = `${origin}/dashboard`

    const ctx = await auth.$context
    const existing = await ctx.internalAdapter.findUserByEmail(AGENT_EMAIL)

    let created = false
    let user
    if (existing) {
      user = await ctx.internalAdapter.updateUserByEmail(AGENT_EMAIL, {
        name: AGENT_NAME,
        emailVerified: true,
      })
      if (!user) return fail("user update failed")
    } else {
      try {
        user = await ctx.internalAdapter.createUser(
          {
            name: AGENT_NAME,
            email: AGENT_EMAIL,
            emailVerified: true,
          },
          { method: "agent" },
        )
        created = true
      } catch (err) {
        logError("POST /api/agents/sign-in-as createUser failed:", err)
        const raced = await ctx.internalAdapter.findUserByEmail(AGENT_EMAIL)
        if (!raced) return fail("user creation failed")
        user = raced.user
      }
    }

    // Owner only on the sign-in that creates the account, so demoting the agent by hand to test a lower rung is not undone the next time you sign in. `console:roles grant agent@local.host owner` puts it back.
    if (created) {
      await db.transaction(async (tx) => {
        await tx
          .update(userTable)
          .set({ role: "owner", roleSetAt: new Date() })
          .where(eq(userTable.id, user.id))
        await recordActivity(tx, {
          action: "role.change",
          actor: { label: "Agent sign-in" },
          summary: roleChangeSummary(AGENT_EMAIL, null, "owner"),
        })
      })
    }

    const session = await ctx.internalAdapter.createSession(user.id).catch((err: unknown) => {
      if (isAPIError(err) && err.body?.code === "BANNED_USER") {
        throw new ApiError(403, "FORBIDDEN", ACCOUNT_BLOCKED)
      }
      if (isAPIError(err) && err.body?.code === "ACCOUNT_DELETED") {
        throw new ApiError(403, "FORBIDDEN", ACCOUNT_DELETED)
      }
      throw err
    })
    const signed = `${session.token}.${await makeSignature(session.token, ctx.secret)}`
    const { name, attributes } = ctx.authCookies.sessionToken
    setCookie(c, name, signed, {
      domain: attributes.domain,
      httpOnly: attributes.httpOnly ?? true,
      maxAge: attributes.maxAge,
      path: attributes.path,
      sameSite: attributes.sameSite ?? "Lax",
      secure: attributes.secure,
    })
    return c.redirect(dashboardUrl, 302)
  })
