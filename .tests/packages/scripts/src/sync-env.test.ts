import { expect, test } from "bun:test"
import { cpSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import { envDrift, envKeys, turboWant } from "../../../../packages/scripts/src/sync-env"
import { root } from "../../../root"
import { tmpDir } from "../../../tmp"

const read = (path: string) => Bun.file(join(root, path)).text()

const keys = envKeys(root)
const all = [...keys.server, ...keys.client]
const example = await read(".env.example")
const docs = await read("web/next/content/docs/manage/environment.mdx")
const turbo = await read("turbo.json")

const without = (text: string, key: string) =>
  text
    .split("\n")
    .filter((line) => !new RegExp(`^(\\| \`${key}\`|${key}=)`).test(line))
    .join("\n")

test("envKeys reads every slice's server and client keys", () => {
  expect(keys.client).toEqual([
    "NEXT_PUBLIC_API_URL",
    "NEXT_PUBLIC_APP_URL",
    "NEXT_PUBLIC_POSTHOG_HOST",
    "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN",
    "NEXT_PUBLIC_USERJOT_URL",
  ])
  expect(keys.server).toEqual([
    "AGENT_SIGNIN_ENABLED",
    "BETTER_AUTH_SECRET",
    "GITHUB_CLIENT_ID",
    "GITHUB_CLIENT_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "HONO_APP_URL",
    "HONO_PORT",
    "HONO_RATE_LIMIT",
    "HONO_RATE_LIMIT_WINDOW_MS",
    "HONO_TRUSTED_ORIGINS",
    "HONO_WEB_URL",
    "HOST",
    "INTERNAL_API_URL",
    "NODE_ENV",
    "POSTGRES_URL",
  ])
})

test("envKeys reads a slice no fixed list named", () => {
  const dir = tmpDir("sync-env-new-slice")
  cpSync(join(root, "packages/env/src"), join(dir, "packages/env/src"), { recursive: true })
  writeFileSync(
    join(dir, "packages/env/src", "mail.ts"),
    "export const env = createEnv({\n  server: {\n    MAIL_API_KEY: z.string(),\n  },\n})\n",
  )
  expect(envKeys(dir).server).toContain("MAIL_API_KEY")
})

test("the repo's mirrors have no drift", () => {
  expect(envDrift({ docs, example, keys: all })).toEqual([])
  expect(turboWant(turbo, keys)).toBe(turbo)
})

test("a key missing from .env.example is named", () => {
  const drift = envDrift({ docs, example: without(example, "HONO_RATE_LIMIT"), keys: all })
  expect(drift).toHaveLength(1)
  expect(drift[0]).toContain("HONO_RATE_LIMIT")
  expect(drift[0]).toContain(".env.example")
})

test("a key missing from the docs table is named, a paired row counts for both", () => {
  const drift = envDrift({ docs: without(docs, "HONO_RATE_LIMIT"), example, keys: all })
  expect(drift).toHaveLength(1)
  expect(drift[0]).toContain("environment.mdx")
  expect(envDrift({ docs: without(docs, "GITHUB_CLIENT_ID"), example, keys: all })).toHaveLength(2)
})

test("a stray line or row naming no key is named", () => {
  const stray = envDrift({
    docs: `${docs}\n| \`STRAY_KEY\` | x | x | x |`,
    example: `${example}\nSTRAY_KEY=1`,
    keys: all,
  })
  expect(stray).toHaveLength(2)
  expect(stray.every((line) => line.includes("STRAY_KEY"))).toBe(true)
})

test("turboWant writes a missing key back and drops a stray one", () => {
  const missing = turbo.replace('    "HONO_RATE_LIMIT",\n', "")
  expect(turboWant(missing, keys)).toBe(turbo)
  const stray = turbo.replace('    "HONO_PORT",\n', '    "HONO_PORT",\n    "STRAY_KEY",\n')
  expect(turboWant(stray, keys)).toBe(turbo)
})

test("sync-env --check passes on the repo", async () => {
  const proc = Bun.spawn(
    [process.execPath, join(root, "packages/scripts/src/sync-env.ts"), "--check"],
    {
      cwd: root,
      stderr: "pipe",
      stdout: "pipe",
    },
  )
  expect(await proc.exited).toBe(0)
})

const checkIn = async (starter: boolean) => {
  const dir = tmpDir("sync-env-fork")
  cpSync(join(root, "packages/env/src"), join(dir, "packages/env/src"), { recursive: true })
  cpSync(join(root, "turbo.json"), join(dir, "turbo.json"))
  cpSync(join(root, ".env.example"), join(dir, ".env.example"))
  if (starter) writeFileSync(join(dir, ".gitpickignore"), "")
  const proc = Bun.spawn(
    [process.execPath, join(root, "packages/scripts/src/sync-env.ts"), "--check"],
    {
      cwd: dir,
      stderr: "pipe",
      stdout: "pipe",
    },
  )
  return await proc.exited
}

test("sync-env --check passes in a fork layout with no docs table", async () => {
  expect(await checkIn(false)).toBe(0)
})

test("sync-env --check fails in the starter when the docs table is gone", async () => {
  expect(await checkIn(true)).not.toBe(0)
})
