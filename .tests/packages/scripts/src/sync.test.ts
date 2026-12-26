import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { generators } from "../../../../packages/scripts/src/sync"
import { root } from "../../../root"
import { tmpDir } from "../../../tmp"

const sync = join(root, "packages/scripts/src/sync.ts")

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
    const dir = tmpDir("sync")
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

  test.each(["sync", "sync --check"])(
    "%s prints one generator after the other",
    async (command) => {
      const dir = tmpDir("sync")
      for (const [name, ms] of [
        ["a", 300],
        ["b", 0],
      ])
        await Bun.write(
          join(dir, `sync-${name}.ts`),
          `console.log("${name} starts")\nawait Bun.sleep(${ms})\nconsole.log("${name} ends")\n`,
        )
      expect(run([dir, ...command.split(" ").slice(1)]).stdout.toString()).toBe(
        "a starts\na ends\nb starts\nb ends\n",
      )
    },
  )

  test("--check exits 0 on the repo", () => {
    expect(run(["--check"]).exitCode).toBe(0)
  }, 120_000)
})
