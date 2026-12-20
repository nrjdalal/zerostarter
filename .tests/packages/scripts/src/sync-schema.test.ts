import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from "node:fs"

import { join } from "pathe"

import { indexText, missingMigration, newFiles } from "../../../../packages/scripts/src/sync-schema"

const root = join(import.meta.dir, "../../../..")
const dirs: string[] = []

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

const table = (column: string) =>
  `import { pgTable, text } from "drizzle-orm/pg-core"\n\nexport const thing = pgTable("thing", {\n  id: text("id").primaryKey(),\n  ${column}\n})\n`

// WHY: a package under .generated that links the db package's drizzle-orm; its baseline migration comes from an offline generate.
const fixture = async () => {
  mkdirSync(join(root, ".generated"), { recursive: true })
  const dir = mkdtempSync(join(root, ".generated/schema-test-"))
  dirs.push(dir)
  mkdirSync(join(dir, "node_modules"))
  symlinkSync(
    join(root, "packages/db/node_modules/drizzle-orm"),
    join(dir, "node_modules/drizzle-orm"),
  )
  await Bun.write(join(dir, "src/schema/thing.ts"), table('name: text("name"),'))
  const base = Bun.spawnSync(
    [
      join(root, "packages/db/node_modules/.bin/drizzle-kit"),
      "generate",
      "--dialect",
      "postgresql",
      "--schema",
      "src/schema",
    ],
    { cwd: dir, stderr: "pipe", stdin: "ignore", stdout: "pipe" },
  )
  expect(base.exitCode).toBe(0)
  return dir
}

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

  test("a schema that matches its migrations passes and leaves no scratch folder", async () => {
    const dir = await fixture()
    const before = readdirSync(join(root, ".generated")).filter((n) =>
      n.startsWith("drizzle-check-"),
    )
    expect(await missingMigration(dir)).toBeUndefined()
    const after = readdirSync(join(root, ".generated")).filter((n) =>
      n.startsWith("drizzle-check-"),
    )
    expect(after).toEqual(before)
  }, 60_000)

  test("a planted column fails, and the committed migrations gain no file", async () => {
    const dir = await fixture()
    await Bun.write(
      join(dir, "src/schema/thing.ts"),
      table('name: text("name"),\n  note: text("note"),'),
    )
    const files = readdirSync(join(dir, "drizzle"), { recursive: true })
    expect(await missingMigration(dir)).toContain("bun run db:generate")
    expect(readdirSync(join(dir, "drizzle"), { recursive: true })).toEqual(files)
  }, 60_000)

  test("a planted column rename fails, though drizzle-kit exits 0 on it", async () => {
    const dir = await fixture()
    await Bun.write(join(dir, "src/schema/thing.ts"), table('name: text("title"),'))
    expect(await missingMigration(dir)).toContain("bun run db:generate")
  }, 60_000)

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
