import { expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

const script = join(import.meta.dir, "../../../../packages/scripts/src/e2e-env.ts")

const run = (dir: string) => Bun.spawnSync(["bun", script, dir], { stderr: "pipe", stdout: "pipe" })

const parse = (text: string) =>
  Object.fromEntries(
    text
      .split("\n")
      .filter((line) => /^[A-Z_]+=/.test(line))
      .map((line) => {
        const at = line.indexOf("=")
        return [line.slice(0, at), line.slice(at + 1).replace(/ #.*$/, "")]
      }),
  )

test("writes every key the e2e suite needs and never prints the secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "e2e-env-"))
  try {
    const result = run(dir)
    expect(result.exitCode).toBe(0)
    const env = parse(readFileSync(join(dir, ".env"), "utf8"))
    expect(env.NODE_ENV).toBe("local")
    expect(env.AGENT_SIGNIN_ENABLED).toBe("true")
    expect(env.BETTER_AUTH_SECRET?.length).toBeGreaterThanOrEqual(32)
    expect(env.CRON_SECRET?.length).toBeGreaterThanOrEqual(16)
    expect(env.GITHUB_CLIENT_ID).toBe("e2e-github-id")
    expect(env.GITHUB_CLIENT_SECRET).toBe("e2e-github-secret")
    expect(env.GOOGLE_CLIENT_ID).toBe("e2e-google-id")
    expect(env.GOOGLE_CLIENT_SECRET).toBe("e2e-google-secret")
    expect(env.POSTGRES_URL).toBe("postgres://postgres@localhost:5432/postgres")
    const output = result.stdout.toString() + result.stderr.toString()
    expect(output).not.toContain(env.BETTER_AUTH_SECRET as string)
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})

test("refuses to overwrite an existing .env", () => {
  const dir = mkdtempSync(join(tmpdir(), "e2e-env-"))
  try {
    writeFileSync(join(dir, ".env"), "KEEP=me\n")
    const result = run(dir)
    expect(result.exitCode).not.toBe(0)
    expect(readFileSync(join(dir, ".env"), "utf8")).toBe("KEEP=me\n")
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})
