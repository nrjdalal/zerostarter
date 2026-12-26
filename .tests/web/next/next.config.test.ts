import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

process.env.SKIP_ENV_VALIDATION = "true"

const dir = tmpDir("agent-upgrade")

describe("web/next/next.config.ts", () => {
  test("next dev writes no upgrade block into AGENTS.md", async () => {
    const { default: config } = await import("../../../web/next/next.config")
    const next = createRequire(fromRoot("web/next/package.json"))
    const { syncAgentUpgradeForDev } = next("next/dist/server/lib/app-info-log")
    await syncAgentUpgradeForDev(dir, config.experimental?.agentUpgrade !== false)
    expect(await Bun.file(join(dir, "AGENTS.md")).exists()).toBe(false)
  })
})

// WHY: the config reads the address once, when it loads, so each address takes a process of its own
const devOrigins = (address: string): string[] => {
  const out = Bun.spawnSync(
    [
      process.execPath,
      "-e",
      'const { default: config } = await import("./next.config.ts"); console.log(JSON.stringify(config.allowedDevOrigins))',
    ],
    { cwd: fromRoot("web/next"), env: { ...process.env, NEXT_PUBLIC_APP_URL: address } },
  )
  return JSON.parse(out.stdout.toString())
}

describe("web/next/next.config.ts development origins", () => {
  test.each([
    ["shop.example.co.uk", ["shop.example.co.uk", "feature.shop.example.co.uk"], ["example.co.uk"]],
    ["my-shop.vercel.app", ["my-shop.vercel.app", "feature.my-shop.vercel.app"], ["vercel.app"]],
    [
      "shop.example.com",
      ["shop.example.com", "feature.shop.example.com"],
      ["example.com", "feature.example.com"],
    ],
  ])(
    "an app at %s is answered at its own address and one name before it",
    (host, answered, others) => {
      const next = createRequire(fromRoot("web/next/package.json"))
      const { isCsrfOriginAllowed } = next("next/dist/server/app-render/csrf-protection")
      const origins = devOrigins(`https://${host}`)
      for (const origin of answered) expect(isCsrfOriginAllowed(origin, origins)).toBe(true)
      for (const origin of others) expect(isCsrfOriginAllowed(origin, origins)).toBe(false)
    },
  )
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
