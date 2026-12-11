import { describe, expect, test } from "bun:test"

import { join } from "pathe"

Object.assign(globalThis, { __BUILD_VERSION__: "1.2.3", __GIT_SHA__: "", __VERSION__: "1.2.3" })
Object.assign(process.env, {
  NEXT_PUBLIC_API_URL: "https://api.example.com",
  NEXT_PUBLIC_APP_URL: "https://example.com",
  NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
  NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "",
  NEXT_PUBLIC_POSTHOG_PROXY: "true",
})
delete process.env.NEXT_PUBLIC_POSTHOG_UI_HOST
delete process.env.NEXT_PUBLIC_USERJOT_URL

const root = join(import.meta.dir, "../../../..")

describe("web-next-client", () => {
  test("reads each public value from process.env, and an empty one as undefined", async () => {
    const { env } = await import("../../../../packages/env/src/web-next-client")
    expect(env as Record<string, unknown>).toEqual({
      NEXT_PUBLIC_API_URL: "https://api.example.com",
      NEXT_PUBLIC_APP_URL: "https://example.com",
      NEXT_PUBLIC_NODE_ENV: process.env.NODE_ENV,
      NEXT_PUBLIC_POSTHOG_HOST: "https://eu.i.posthog.com",
      NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: undefined,
      NEXT_PUBLIC_POSTHOG_PROXY: "true",
      NEXT_PUBLIC_POSTHOG_UI_HOST: undefined,
      NEXT_PUBLIC_USERJOT_URL: undefined,
    })
  })

  test("holds the same public keys and values that web-next checks with zod", async () => {
    const { env } = await import("../../../../packages/env/src/web-next-client")
    const checked = (await import("../../../../packages/env/src/web-next")).env
    const publicOf = (values: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(values).filter(([key]) => key.startsWith("NEXT_PUBLIC_")))
    expect(publicOf({ ...checked })).toEqual(publicOf(env))
  })

  test("re-exports the build version and the env checkers the client uses", async () => {
    const client = await import("../../../../packages/env/src/web-next-client")
    expect(client.BUILD_VERSION).toBe("1.2.3")
    expect(client.isDevelopment("development")).toBe(true)
    expect(client.isProduction("production")).toBe(true)
  })

  test("the files every route loads import neither zod nor an env module that holds it", async () => {
    const files = [
      "web/next/instrumentation-client.ts",
      "web/next/src/app/layout.tsx",
      "web/next/src/app/providers.tsx",
      "web/next/src/components/common/access.tsx",
      "web/next/src/components/common/navbar.tsx",
      "web/next/src/components/docs/sidebar.tsx",
      "web/next/src/components/shell/sidebar-user-menu.tsx",
      "web/next/src/lib/config.ts",
      "web/next/src/lib/utils.ts",
    ]
    const imports = /from\s+"(zod|@\/lib\/zod|@packages\/env|@packages\/env\/web-next)"/
    const found: string[] = []
    for (const file of files) {
      const match = (await Bun.file(join(root, file)).text()).match(imports)
      if (match) found.push(`${file}: ${match[1]}`)
    }
    expect(found).toEqual([])
  })

  test("the sign-in dialog, which imports zod, loads only on demand", async () => {
    const access = await Bun.file(join(root, "web/next/src/components/common/access.tsx")).text()
    const dialog = await Bun.file(
      join(root, "web/next/src/components/common/access-dialog.tsx"),
    ).text()
    expect(dialog).toMatch(/from\s+"@\/lib\/zod"/)
    expect(access).toMatch(/import\("\.\/access-dialog"\)/)
    expect(access).not.toMatch(/from\s+"\.\/access-dialog"/)
  })
})
