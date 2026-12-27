import { AVATAR_ORIGINS } from "@packages/config/limits"
import {
  account,
  db,
  invitation,
  logError,
  member,
  organization,
  session,
  team,
  teamMember,
  user,
  verification,
} from "@packages/db"
import { env } from "@packages/env/auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { betterAuth } from "better-auth/minimal"

import { grantConsoleAccessOnSignIn } from "@/allowlist"
import { deleteUser } from "@/delete-user"
import { recordLastActive } from "@/last-active"
import { cookieConfig, localhostHost } from "@/lib/utils"
import type { ParsedHost } from "@/lib/utils"
import { logOutOthers } from "@/log-out-others"
import { adapterConfig, schemaOptions } from "@/schema"

// The app host's tldts breakdown, inlined at build by @packages/scripts/src/generate-env.ts (see tsdown.config.ts define), so no Public Suffix List ships at runtime. A runtime .localhost host (portless dev, injected after the build) overrides it so web and api share the cookie.
declare const __DERIVED_TLDTS__: ParsedHost
const { cookieDomain, cookiePrefix, isPrivate } = cookieConfig(
  localhostHost(env.HONO_APP_URL) ?? __DERIVED_TLDTS__,
)

// On a public hosting suffix (isPrivate) web and api are sibling sites that cannot share a cookie, so the browser only ever talks to the web, which proxies /api to us and Better Auth builds OAuth callbacks and cookies for the web origin. Everything stays first-party to the web: no cross-site cookie, no handoff.
const apiOrigin = new URL(env.HONO_APP_URL).origin
const nonApiOrigins = [
  ...new Set(
    env.HONO_TRUSTED_ORIGINS.map((o) => {
      try {
        return o.includes("?") ? "" : new URL(o).origin
      } catch {
        return ""
      }
    }).filter((o) => o && o !== "null" && o !== apiOrigin),
  ),
]
const webOrigin = env.HONO_WEB_URL ? new URL(env.HONO_WEB_URL).origin : nonApiOrigins[0]

// WHY: the app's own addresses, for sign-in and for the API's signed-in routes. Each entry also stays as written, since a wildcard or an app scheme is no plain origin.
const trustedOrigins = [apiOrigin, ...nonApiOrigins, ...env.HONO_TRUSTED_ORIGINS]
if (env.HONO_WEB_URL) trustedOrigins.push(new URL(env.HONO_WEB_URL).origin)

// HONO_WEB_URL names the web origin explicitly. Without it, the first non-api HONO_TRUSTED_ORIGINS entry is inferred, for where a failed sign-in lands and for a public-suffix host's baseURL. On such a host, with none distinct from the api, baseURL falls back to the api and cross-origin OAuth cannot complete; with several, it pins to whichever is listed first. Warn either way and point at HONO_WEB_URL.
if (isPrivate && !env.HONO_WEB_URL && nonApiOrigins.length === 0) {
  console.warn(
    `[auth] HONO_APP_URL is a public-suffix host but no HONO_TRUSTED_ORIGINS entry differs from it, so baseURL falls back to the api and sign-in cannot complete (cross-origin OAuth will fail). Set HONO_WEB_URL to your web origin, or use a custom domain.`,
  )
} else if (isPrivate && !env.HONO_WEB_URL && nonApiOrigins.length > 1) {
  console.warn(
    `[auth] inferred the web origin as the first non-api HONO_TRUSTED_ORIGINS entry (${webOrigin}), but ${nonApiOrigins.length} distinct non-api origins are trusted. Set HONO_WEB_URL to pin it explicitly.`,
  )
}

export type SocialProvider = "github" | "google"
export type AuthProvider = SocialProvider | "magic-link"

// A provider is enabled only when both of its OAuth credentials are set; a fork can ship with any subset (or none, relying on magic link).
export const enabledSocialProviders: SocialProvider[] = [
  ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? (["github"] as const) : []),
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? (["google"] as const) : []),
]

const PICTURE_FIELDS: Record<string, string> = {
  "/organization/create": "logo",
  "/organization/update": "logo",
  "/sign-up/email": "image",
  "/update-user": "image",
}

const listedPicture = (value: unknown) => {
  const url = typeof value === "string" ? URL.parse(value) : null
  if (url && AVATAR_ORIGINS.includes(`${url.protocol}//${url.host}`)) return url.href
  throw new APIError("BAD_REQUEST", {
    message:
      url?.hostname && !AVATAR_ORIGINS.includes(`https://${url.hostname}`)
        ? `Can't use pictures from ${url.hostname}.`
        : "Can't use this picture.",
  })
}

// WHY: these hosts send the visitor's address in a header of their own.
const HOST_HEADERS = {
  FLY_APP_NAME: "fly-client-ip",
  RAILWAY_PROJECT_ID: "x-real-ip",
  RENDER: "cf-connecting-ip",
}
const hostHeader = Object.entries(HOST_HEADERS).find(([name]) => process.env[name])?.[1]

export const auth = betterAuth({
  baseURL: (isPrivate && webOrigin) || env.HONO_APP_URL,
  database: drizzleAdapter(db, {
    ...adapterConfig,
    schema: {
      account,
      invitation,
      member,
      organization,
      session,
      team,
      teamMember,
      user,
      verification,
    },
  }),
  databaseHooks: {
    session: {
      create: { after: recordLastActive, before: grantConsoleAccessOnSignIn },
      update: { after: recordLastActive },
    },
    user: {
      create: {
        // WHY: one answer for every address that the provider has not confirmed
        before: async ({ emailVerified }, context) => {
          if (emailVerified) return
          if (context?.path === "/callback/:id") {
            context.context.logger.error("account_not_linked")
            throw new APIError("UNAUTHORIZED", { code: "account_not_linked" })
          }
          if (context?.path === "/sign-in/social") {
            const refusal = { code: "OAUTH_LINK_ERROR", message: "account not linked" }
            throw APIError.from("UNAUTHORIZED", refusal)
          }
        },
      },
      delete: { before: deleteUser },
    },
  },
  hooks: {
    after: logOutOthers,
    before: createAuthMiddleware(async ({ body, path }) => {
      const field = PICTURE_FIELDS[path]
      const inData = path === "/organization/update"
      const value = (inData ? body?.data : body)?.[field]
      if (!field || (value ?? "") === "") return
      const picture = { [field]: listedPicture(value) }
      return { context: { body: inData ? { data: picture } : picture } }
    }),
  },
  // WHY: the library's own lines go through the same log as ours.
  logger: { log: (_level, message, ...parts) => logError(`[Better Auth] ${message}`, ...parts) },
  onAPIError: {
    // WHY: with none, a sign-in that fails before its own page is known ends on the library's page.
    errorURL: webOrigin,
    throw: true,
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 300,
    },
    // WHY: Better Auth lists devices only for a sign-in younger than freshAge, a day by default, and a sign-in never gets younger, so the settings page would lose the list on its second day.
    freshAge: 0,
  },
  trustedOrigins,
  ...schemaOptions,
  advanced: {
    ipAddress: {
      ipAddressHeaders: [env.HONO_CLIENT_IP_HEADER, "x-forwarded-for", hostHeader].filter(
        (header) => header !== undefined,
      ),
    },
    // The environment name-prefix isolates cookie names across envs; it applies independent of the cookie-mode switch below (a private-suffix env would still want it).
    ...(cookiePrefix && { cookiePrefix }),
    // Cross-subdomain (custom domains, portless localhost) shares one Domain cookie. A public hosting suffix (isPrivate) and a bare host both stay host-only with SameSite=Lax: on a public suffix the client routes same-origin through the web proxy so the cookie is first-party to the web, and a bare host has no shareable parent to widen to.
    ...(!isPrivate && cookieDomain
      ? {
          crossSubDomainCookies: {
            domain: cookieDomain,
            enabled: true,
          },
        }
      : {}),
    // WHY: a join reads the relations in packages/db/src/schema/auth.ts, which `bun run sync:auth-schema` writes
    database: { joins: true },
  },
  socialProviders: {
    ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
      : {}),
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } }
      : {}),
  },
  user: { ...schemaOptions.user, deleteUser: { enabled: true } },
})

// Magic-link sign-in shows in the UI only when its server plugin is registered; add `magicLink({ sendMagicLink })` to `plugins` in @/schema (and implement the sender) to enable it.
export const magicLinkEnabled = (auth.options.plugins ?? []).some(
  (p) => (p.id as string) === "magic-link",
)

export const enabledProviders: AuthProvider[] = [
  ...enabledSocialProviders,
  ...(magicLinkEnabled ? (["magic-link"] as const) : []),
]

export type Session = typeof auth.$Infer.Session
