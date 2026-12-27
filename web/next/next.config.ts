import { readFileSync } from "node:fs"

import { AVATAR_ORIGINS } from "@packages/config/limits"
import { getBuildVersion, getSafeEnv } from "@packages/env"
// Must stay above the web-next import: that module validates env when it evaluates, and imports hoist, so a call placed lower would run too late. bun fmt leaves a bare import in its place but sorts named imports around it, so keep this one above the web-next import by hand.
import "@packages/env/load-dotenv"
import { env } from "@packages/env/web-next"
import { createMDX } from "fumadocs-mdx/next"
import type { NextConfig } from "next"
import { resolve } from "pathe"

getSafeEnv(env, "@web/next")

// @packages/scripts/src/generate-env.ts (web target) derives this before next build (next.config cannot read NEXT_PUBLIC_ vars itself): the session cookie prefix for the signed-out rules below, and isPrivate, inlined as NEXT_PUBLIC_IS_PRIVATE so that on a public hosting suffix the client routes auth same-origin. Missing file (e.g. a bare next build) falls back to false and the `better-auth` prefix.
const webEnv = ((): { cookiePrefix?: string | null; isPrivate?: boolean } => {
  // KEEP ORDER: paths tried in this order: next build's own folder, then the repo root
  for (const candidate of [".generated/web-env.json", "../../.generated/web-env.json"]) {
    try {
      return JSON.parse(readFileSync(resolve(process.cwd(), candidate), "utf8"))
    } catch {
      continue
    }
  }
  return {}
})()

const isPrivate = webEnv.isPrivate === true

const detectLibc = () => {
  if (process.platform !== "linux") return undefined
  try {
    const report = process.report?.getReport() as { header?: { glibcVersionRuntime?: string } }
    return report?.header?.glibcVersionRuntime ? "glibc" : "musl"
  } catch {
    return "musl"
  }
}

const libc = detectLibc()
const libcExcludes = {
  glibc: [
    "../../node_modules/.bun/@img+sharp-libvips-linuxmusl-*@*/**",
    "../../node_modules/.bun/@img+sharp-linuxmusl-*@*/**",
    "../../node_modules/.bun/@takumi-rs+core-linux-*-musl@*/**",
    "../../node_modules/.bun/@takumi-rs+wasm@*/node_modules/@takumi-rs/wasm/pkg/**",
  ],
  musl: [
    "../../node_modules/.bun/@img+sharp-libvips-linux-*@*/**",
    "../../node_modules/.bun/@img+sharp-linux-*@*/**",
    "../../node_modules/.bun/@takumi-rs+core-linux-*-gnu@*/**",
    "../../node_modules/.bun/@takumi-rs+wasm@*/node_modules/@takumi-rs/wasm/pkg/**",
  ],
}

const parseUrl = (url: string | undefined) => {
  try {
    return url ? new URL(url) : undefined
  } catch {
    return undefined
  }
}

// WHY: next dev allows every .localhost name by itself, and any other address only when it is named here: the app's own host, and one label before it
const appDevHost = parseUrl(env.NEXT_PUBLIC_APP_URL)?.hostname

const apiOrigin = parseUrl(env.NEXT_PUBLIC_API_URL)?.origin
const posthogSources = ["https://*.posthog.com", parseUrl(env.NEXT_PUBLIC_POSTHOG_HOST)?.origin]

const contentSecurityPolicy = Object.entries({
  "base-uri": ["'self'"],
  "connect-src": ["'self'", apiOrigin, apiOrigin?.replace(/^http/, "ws"), ...posthogSources],
  "default-src": ["'self'"],
  "font-src": ["'self'"],
  "form-action": ["'self'", ...(process.env.NODE_ENV === "production" ? [] : [apiOrigin])],
  "frame-ancestors": ["'none'"],
  "img-src": ["'self'", "blob:", "data:", ...AVATAR_ORIGINS],
  "object-src": ["'none'"],
  "script-src": [
    "'self'",
    ...(process.env.NODE_ENV === "production" ? [] : ["'unsafe-eval'"]),
    "'unsafe-inline'",
    ...posthogSources,
  ],
  "style-src": ["'self'", "'unsafe-inline'"],
  "worker-src": ["'self'", "blob:"],
})
  .map(([directive, sources]) =>
    [directive, ...new Set(sources.filter(Boolean).toSorted())].join(" "),
  )
  .join("; ")

const sessionCookie = `(?:__Secure-)?${webEnv.cookiePrefix ?? "better-auth"}\\.session_token`

const signedOut = [
  { key: "cookie", type: "header" as const, value: `(?:.*;\\s*)?${sessionCookie}=.*` },
]

const buildVersion = getBuildVersion()

const nextConfig: NextConfig = {
  // Off because this repo writes its own agent guides: the root AGENTS.md is generated (skills-manager owns its skills tables) and CLAUDE.md is a symlink to it, so a second writer would fight both. Left on, `next dev` upserts a managed block whenever it detects an AI agent, and its own text says removing it from a diff only re-creates it. The Next 16.3 docs it points at are worth reading; see the AI agents note in web/next/content/docs/getting-started/working-with-agents.mdx.
  agentRules: false,
  cacheComponents: true,
  cacheLife: { blog: { expire: 31536000, revalidate: 60 } },
  // WHY: the landing page writes BUILD_VERSION into its card's address, and localPatterns below allows that one address, so both take it from here and cannot differ.
  env: { BUILD_VERSION: buildVersion, NEXT_PUBLIC_IS_PRIVATE: String(isPrivate) },
  // WHY: since 16.5, next dev writes a second managed block into AGENTS.md on every start, off for the same reason as agentRules; this also turns off Next's upgrade and security reminders in next dev and next build.
  experimental: { agentUpgrade: false, turbopackRustReactCompiler: true },
  headers: async () => [
    {
      headers: [
        { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        {
          key: "Permissions-Policy",
          value: "browsing-topics=(), camera=(), geolocation=(), microphone=()",
        },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
      source: "/((?!api/).*)",
    },
  ],
  images: {
    formats: ["image/avif", "image/webp"],
    // WHY: the first entry is Next's own default, which takes no picture with a query.
    localPatterns: [
      { pathname: "**", search: "" },
      { pathname: "/og", search: `?v=${buildVersion}` },
    ],
    maximumDiskCacheSize: 100_000_000,
  },
  // Standalone is the Docker runner's input only. Vercel builds through a Next adapter, and since 16.3.0 an adapter build writes no .nft.json trace files, so the standalone copy step reads next-server.js.nft.json and fails the build with ENOENT.
  ...(!process.env.VERCEL && {
    cacheHandler: resolve(process.cwd(), "cache-handler.cjs"),
    output: "standalone" as const,
  }),
  ...(appDevHost && { allowedDevOrigins: [appDevHost, `*.${appDevHost}`] }),
  ...(libc && {
    outputFileTracingExcludes: {
      "*": [
        ...libcExcludes[libc],
        // WHY: 4 MB of font sizes that only next/font/google reads, while it builds.
        "../../node_modules/.bun/next@*/node_modules/next/dist/server/capsize-font-metrics.json",
      ],
    },
    // Kept for Vercel: /og is traced into its own function and needs the takumi core binary here; removing it 500s /og at runtime (redundant only in Docker standalone).
    outputFileTracingIncludes: {
      "/og": [`node_modules/@takumi-rs/core-linux-*-${{ glibc: "gnu", musl: "musl" }[libc]}/**`],
    },
  }),
  partialPrefetching: true,
  poweredByHeader: false,
  reactCompiler: true,
  redirects: async () => [
    {
      destination: "/?error=signed_out",
      missing: signedOut,
      permanent: false,
      source: "/dashboard/:path*",
    },
  ],
  rewrites: async () => ({
    afterFiles: [
      {
        destination: `${env.INTERNAL_API_URL || env.NEXT_PUBLIC_API_URL}/api/:path*`,
        source: "/api/:path*",
      },
      {
        destination: "/llms.txt/blog/:path*",
        source: "/blog/:path*.md",
      },
      {
        destination: "/llms.txt/blog/:path*",
        source: "/blog/:path*.txt",
      },
      {
        destination: "/llms.txt/docs/:path*",
        source: "/docs/:path*.md",
      },
      {
        destination: "/llms.txt/docs/:path*",
        source: "/docs/:path*.txt",
      },
    ],
    beforeFiles: [{ destination: "/_404", missing: signedOut, source: "/console/:path*" }],
  }),
  serverExternalPackages: ["@takumi-rs/core", "takumi-js"],
  typedRoutes: true,
}

const withMDX = createMDX()
export default withMDX(nextConfig)
