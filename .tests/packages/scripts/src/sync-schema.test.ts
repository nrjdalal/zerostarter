import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { indexText, newFiles } from "../../../../packages/scripts/src/sync-schema"

const root = join(import.meta.dir, "../../../..")

describe("sync-schema", () => {
  test("indexText sorts the files, skips index.ts and writes the @/schema form", () => {
    expect(indexText(["waitlist.ts", "index.ts", "auth.ts", "console.ts"])).toBe(
      'export * from "@/schema/auth"\nexport * from "@/schema/console"\nexport * from "@/schema/waitlist"\n',
    )
  })

  test("newFiles returns only the files absent before", () => {
    expect(newFiles(["0000_a.sql", "meta"], ["0000_a.sql", "0001_b.sql", "meta"])).toEqual([
      "0001_b.sql",
    ])
  })

  test("--check passes on the checkout, whose schema, index and migrations agree", () => {
    const out = Bun.spawnSync(["bun", "packages/scripts/src/sync-schema.ts", "--check"], {
      cwd: root,
      stderr: "pipe",
      stdout: "pipe",
    })
    expect(out.stderr.toString()).toBe("")
    expect(out.exitCode).toBe(0)
  }, 150_000)
})
