import type { FeatureKey } from "./features"

// Brand identity for this app: the single source a fork edits to rebrand. web reads it via lib/config.ts.
export const site = {
  name: "ZeroStarter",
  agent: {
    name: "LocalAgent",
    email: "agent@local.host",
  },
  // WHY: the browser loads this file on every page, so keep this text short; the long one for agents is llmsFullPreamble in web/next/docs.config.ts.
  apiReferenceDescription: `API Reference for your instance.
- [Dashboard](/dashboard) - Client-side dashboard application
- [Better Auth Instance](/api/auth/reference) - Better Auth API reference
- [hono/client](/docs/getting-started/type-safe-api) - Type-safe API client for frontend`,
  description:
    "Modern, type-safe/RPC starter monorepo with foundations for building scalable SaaS products with clean architecture, automation, and great developer experience.",
  logo: "/icon.svg",
  social: {
    discord: "https://discord.gg/38FeAUmHSZ",
    github: "https://github.com/nrjdalal/zerostarter",
    x: "https://x.com/nrjdalal",
  },
  tagline: "Production-ready SaaS infrastructure with world-class human and agent DX",
} as const

export type Site = typeof site

// Optional surfaces a fork enables or disables. Typed boolean (not `as const`) so a fork can flip them and the runtime gates are not dead code. Off means the routes 404 and the links, nav, sitemap, llms, and search drop the surface; the CLI init sets these per fork, and any can be turned back on later. waitlist off makes the home a plain landing page.
export const features: Record<FeatureKey, boolean> = {
  allowlist: true,
  apiDocs: true,
  blog: true,
  docs: true,
  internalDocs: true,
  organizations: true,
  waitlist: true,
}

export type Feature = keyof typeof features
