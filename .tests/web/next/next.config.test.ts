import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"

import { join } from "pathe"

process.env.SKIP_ENV_VALIDATION = "true"

const dir = mkdtempSync(join(tmpdir(), "zs-agent-upgrade-"))
afterAll(() => rmSync(dir, { force: true, recursive: true }))

describe("web/next/next.config.ts", () => {
  test("next dev writes no upgrade block into AGENTS.md", async () => {
    const { default: config } = await import("../../../web/next/next.config")
    const next = createRequire(join(import.meta.dir, "../../../web/next/package.json"))
    const { syncAgentUpgradeForDev } = next("next/dist/server/lib/app-info-log")
    await syncAgentUpgradeForDev(dir, config.experimental?.agentUpgrade !== false)
    expect(await Bun.file(join(dir, "AGENTS.md")).exists()).toBe(false)
  })
})

describe("web/next/next.config.ts signed-out rules", () => {
  const prefix = (() => {
    try {
      return require("../../../.generated/web-env.json").cookiePrefix ?? "better-auth"
    } catch {
      return "better-auth"
    }
  })()

  const rules = async () => {
    const { default: config } = await import("../../../web/next/next.config")
    const redirects = await config.redirects!()
    const rewrites = (await config.rewrites!()) as { beforeFiles: typeof redirects }
    return [
      redirects.find((r) => r.source === "/dashboard/:path*")!,
      rewrites.beforeFiles.find((r) => r.source === "/console/:path*")!,
    ]
  }

  const passes = (rule: { missing?: { value?: string }[] }, cookie: string) =>
    new RegExp(`^${rule.missing![0].value}$`).test(cookie)

  test("this site's own session cookie passes to the page's gate, in either form", async () => {
    for (const rule of await rules()) {
      for (const cookie of [
        `${prefix}.session_token=x`,
        `__Secure-${prefix}.session_token=x`,
        `theme=dark; __Secure-${prefix}.session_token=x`,
      ]) {
        expect(passes(rule, cookie)).toBe(true)
      }
    }
  })

  test("another site's session cookie on a shared parent domain is answered as signed out", async () => {
    for (const rule of await rules()) {
      for (const cookie of [
        "__Secure-other-site.session_token=x",
        "theme=dark; other-site.session_token=x",
        `x${prefix}.session_token=x`,
      ]) {
        expect(passes(rule, cookie)).toBe(false)
      }
    }
  })
})

describe("web/next/next.config.ts PostHog proxy", () => {
  const config = async (proxy: string) => {
    const script = `const c = (await import(${JSON.stringify(join(import.meta.dir, "../../../web/next/next.config"))})).default
const { afterFiles } = await c.rewrites()
console.log(JSON.stringify({ ingest: afterFiles.filter((r) => r.source.startsWith("/ingest")), skip: c.skipTrailingSlashRedirect ?? null }))`
    const run = Bun.spawnSync(["bun", "-e", script], {
      env: {
        ...process.env,
        NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com",
        NEXT_PUBLIC_POSTHOG_PROXY: proxy,
        SKIP_ENV_VALIDATION: "true",
      },
    })
    expect(run.stderr.toString()).toBe("")
    return JSON.parse(run.stdout.toString())
  }

  test("off by default: no /ingest rewrites and the trailing slash redirect stays", async () => {
    expect(await config("")).toEqual({ ingest: [], skip: null })
  })

  test("on: /ingest rewrites to the region's assets and app hosts, with no trailing slash redirect", async () => {
    expect(await config("true")).toEqual({
      ingest: [
        { destination: "https://us.i.posthog.com/i/v0/e/", source: "/ingest/i-v0-e" },
        {
          destination: "https://us-assets.i.posthog.com/static/:path*.js",
          source: "/ingest/assets/:path*",
        },
        {
          destination: "https://us-assets.i.posthog.com/static/:path*",
          source: "/ingest/static/:path*",
        },
        {
          destination: "https://us-assets.i.posthog.com/array/:path*",
          source: "/ingest/array/:path*",
        },
        { destination: "https://us.i.posthog.com/:path*", source: "/ingest/:path*" },
      ],
      skip: true,
    })
  })
})
