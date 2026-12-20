import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { generators } from "../../../../packages/scripts/src/sync"

const root = join(import.meta.dir, "../../../..")
const sync = join(root, "packages/scripts/src/sync.ts")
const dirs: string[] = []

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

const run = (args: string[]) =>
  Bun.spawnSync([process.execPath, sync, ...args], { cwd: root, stderr: "pipe", stdout: "pipe" })

describe("generators", () => {
  const names = generators(join(root, "packages/scripts/src"))

  test.each([
    "skills-manager.ts",
    "sync-auth-schema.ts",
    "sync-config.ts",
    "sync-ignore.ts",
    "sync-schema.ts",
  ])("holds %s", (name) => expect(names).toContain(name))

  test.each(["sync-deps.ts", "sync-shadcn.ts"])("leaves out %s", (name) =>
    expect(names).not.toContain(name),
  )
})

describe("sync.ts", () => {
  test("--check runs every generator and names each failure", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sync-"))
    dirs.push(dir)
    await Bun.write(
      join(dir, "sync-bad.ts"),
      `process.exit(process.argv.includes("--check") ? 1 : 0)\n`,
    )
    await Bun.write(join(dir, "sync-good.ts"), `console.log("good ran")\nprocess.exit(0)\n`)
    const out = run([dir, "--check"])
    expect(out.exitCode).toBe(1)
    const text = out.stdout.toString() + out.stderr.toString()
    expect(text).toContain("sync-bad.ts")
    expect(text).toContain("good ran")
    expect(text).not.toMatch(/failed:.*sync-good/)
  })

  test("--check exits 0 on the repo", () => {
    expect(run(["--check"]).exitCode).toBe(0)
  }, 120_000)
})
