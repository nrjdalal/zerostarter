import { afterAll, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from "node:fs"

import { join } from "pathe"

import { missingMigration } from "../../../../packages/scripts/src/sync-schema"
import { root } from "../../../root"

const dirs: string[] = []

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

const table = (column: string) =>
  `import { pgTable, text } from "drizzle-orm/pg-core"\n\nexport const thing = pgTable("thing", {\n  id: text("id").primaryKey(),\n  ${column}\n})\n`

const generate = async (cwd: string) => {
  const proc = Bun.spawn(
    [
      join(root, "packages/db/node_modules/.bin/drizzle-kit"),
      "generate",
      "--dialect",
      "postgresql",
      "--schema",
      "src/schema",
    ],
    { cwd, stderr: "ignore", stdin: "ignore", stdout: "ignore" },
  )
  expect(await proc.exited).toBe(0)
}

// WHY: a package under .generated that links the db package's drizzle-orm
const folder = () => {
  mkdirSync(join(root, ".generated"), { recursive: true })
  const dir = mkdtempSync(join(root, ".generated/schema-test-"))
  dirs.push(dir)
  mkdirSync(join(dir, "node_modules"))
  symlinkSync(
    join(root, "packages/db/node_modules/drizzle-orm"),
    join(dir, "node_modules/drizzle-orm"),
  )
  return dir
}

// WHY: a drizzle-kit run is what these tests wait on, so the baseline migration is made once and each test gets a copy
const makeBaseline = async () => {
  const dir = folder()
  await Bun.write(join(dir, "src/schema/thing.ts"), table('name: text("name"),'))
  await generate(dir)
  return dir
}
let baseline: ReturnType<typeof makeBaseline> | undefined
const fixture = async () => {
  const from = await (baseline ??= makeBaseline())
  const dir = folder()
  for (const path of ["drizzle", "src"])
    cpSync(join(from, path), join(dir, path), { recursive: true })
  return dir
}

describe("sync-schema", () => {
  // WHY: the script writes into the repo it sits in, so a throwaway repo gets a copy of it
  const syncIndex = async (dir: string) => {
    for (const file of ["lib/generated.ts", "sync-schema.ts"])
      cpSync(join(root, "packages/scripts/src", file), join(dir, "packages/scripts/src", file))
    const { exitCode } = Bun.spawnSync(["bun", "packages/scripts/src/sync-schema.ts"], { cwd: dir })
    expect(exitCode).toBe(0)
    return Bun.file(join(dir, "packages/db/src/schema/index.ts")).text()
  }

  test("a folder with no subfolder gets a sorted index, and a second sync changes nothing", async () => {
    const dir = folder()
    const schema = join(dir, "packages/db/src/schema")
    for (const file of ["waitlist", "auth"]) await Bun.write(join(schema, `${file}.ts`), "")
    const index = 'export * from "@/schema/auth"\nexport * from "@/schema/waitlist"\n'
    expect(await syncIndex(dir)).toBe(index)
    expect(await syncIndex(dir)).toBe(index)
  }, 60_000)

  test("the index keeps its lines in their order, drops a deleted file's, and adds the rest at the end", async () => {
    const dir = folder()
    const schema = join(dir, "packages/db/src/schema")
    for (const file of [
      "auth",
      "billing/invoice",
      "reports/daily",
      "reports/index",
      "shop/invoice",
    ])
      await Bun.write(join(schema, `${file}.ts`), "")
    await Bun.write(
      join(schema, "index.ts"),
      `export * from "@/schema/gone"
export * from "./shop/invoice.js"; // sales
export * from './old/gone'

// the names the app uses
export {
  user as person,
} from "@/schema/auth"
export * from "@/mine/ticket"
export * from './reports/index'
`,
    )
    expect(await syncIndex(dir)).toBe(`export * from "./shop/invoice.js"; // sales

// the names the app uses
export {
  user as person,
} from "@/schema/auth"
export * from "@/mine/ticket"
export * from './reports/index'
export * from "@/schema/auth"
export * from "@/schema/billing/invoice"
export * from "@/schema/reports/daily"
`)
  }, 60_000)

  test.concurrent.each([
    ["beside a new helper of its name that sorts first", "billing/thing.ts", "a/help.ts", "thing"],
    ["in a .js file", "billing/thing.js", "shop.ts", "shop"],
    [
      "in a folder's index.ts, beside a new file of the folder's name",
      "billing/index.ts",
      "billing.ts",
      "plans",
    ],
  ])(
    "no DROP TABLE for a table in a subfolder: %s",
    async (_, file, added, name) => {
      const dir = folder()
      const db = join(dir, "packages/db")
      const path = file.replace(/(\/index)?\.\w+$/, "")
      await Bun.write(
        join(db, "tsconfig.json"),
        '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      )
      await Bun.write(join(db, "src/schema", file), table('name: text("name"),'))
      await Bun.write(join(db, "src/schema/index.ts"), `export * from "@/schema/${path}"\n`)
      await generate(db)
      await Bun.write(join(db, "src/schema", added), `export const ${name} = 1\n`)
      await syncIndex(dir)
      await generate(db)
      const sql = [...new Bun.Glob("drizzle/*.sql").scanSync(db)].map((sqlFile) =>
        Bun.file(join(db, sqlFile)).text(),
      )
      const text = (await Promise.all(sql)).join("\n")
      expect(text).toContain("CREATE TABLE")
      expect(text).not.toContain("DROP TABLE")
    },
    60_000,
  )

  test("a schema that matches its migrations passes", async () => {
    const dir = await fixture()
    expect(await missingMigration(dir)).toBeUndefined()
  }, 60_000)

  test("a planted column fails, and the committed migrations gain no file", async () => {
    const dir = await fixture()
    await Bun.write(
      join(dir, "src/schema/thing.ts"),
      table('name: text("name"),\n  note: text("note"),'),
    )
    const files = readdirSync(join(dir, "drizzle"), { recursive: true })
    expect(await missingMigration(dir)).toContain("the schema changed with no migration")
    expect(readdirSync(join(dir, "drizzle"), { recursive: true })).toEqual(files)
  }, 60_000)

  test("a planted column rename fails, though drizzle-kit exits 0 on it", async () => {
    const dir = await fixture()
    await Bun.write(join(dir, "src/schema/thing.ts"), table('name: text("title"),'))
    expect(await missingMigration(dir)).toContain("bun run db:generate")
  }, 60_000)
})
