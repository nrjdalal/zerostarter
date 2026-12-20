import { cpSync, readdirSync, rmSync } from "node:fs"

import { join, relative, resolve } from "pathe"

import { syncFiles } from "./lib/generated"

// WHY: writes packages/db/src/schema/index.ts as one export per schema file, and fails when a schema edit has no migration: it copies packages/db/drizzle to a scratch folder, runs drizzle-kit generate into the copy, and fails when the copy gains a file. The generate step reads only the schema and the snapshot and never connects to a database, so its flags stand in for drizzle.config.ts, which would load the env. It never writes a migration; bun run db:generate stays the only way one is written.
const root = resolve(import.meta.dir, "../../..")
const dbPackage = join(root, "packages/db")
const schemaDir = join(dbPackage, "src/schema")
const migrations = join(dbPackage, "drizzle")
const scratch = join(root, ".generated/drizzle-check")
const TIMEOUT_MS = 120_000

export const indexText = (files: string[]): string =>
  files
    .filter((file) => file.endsWith(".ts") && file !== "index.ts")
    .map((file) => file.slice(0, -3))
    .sort()
    .map((name) => `export * from "@/schema/${name}"\n`)
    .join("")

export const newFiles = (before: string[], after: string[]): string[] =>
  after.filter((file) => !before.includes(file))

const list = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String)

const missingMigration = async (): Promise<string | undefined> => {
  rmSync(scratch, { force: true, recursive: true })
  try {
    cpSync(migrations, scratch, { recursive: true })
    const proc = Bun.spawn(
      [
        "bunx",
        "drizzle-kit",
        "generate",
        "--dialect",
        "postgresql",
        "--schema",
        "src/schema",
        "--out",
        relative(dbPackage, scratch),
      ],
      { cwd: dbPackage, stderr: "pipe", stdin: "ignore", stdout: "pipe", timeout: TIMEOUT_MS },
    )
    const [out, err, status] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    if (proc.signalCode)
      return "drizzle-kit generate timed out; the schema changed with no migration (it may ask about a rename); run bun run db:generate"
    if (status !== 0) return `drizzle-kit generate failed (${status}):\n${err || out}`
    if (newFiles(list(migrations), list(scratch)).length)
      return "the schema changed with no migration; run bun run db:generate"
  } finally {
    rmSync(scratch, { force: true, recursive: true })
  }
}

if (import.meta.main) {
  await syncFiles(
    [{ path: join(schemaDir, "index.ts"), want: indexText(readdirSync(schemaDir)) }],
    { fix: "bun run sync" },
  )
  const problem = await missingMigration()
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
}
