import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"

import { join, relative, resolve } from "pathe"

import { checkMode, syncFiles } from "./lib/generated"

// WHY: writes packages/db/src/schema/index.ts as one export per schema file, and with --check fails when a schema edit has no migration: it copies packages/db/drizzle to a scratch folder and runs drizzle-kit generate into the copy, which reads only the schema and the snapshot and never connects to a database, so its flags stand in for drizzle.config.ts, which would load the env. Only drizzle-kit's own "No schema changes" passes, since it exits 0 after refusing a rename prompt with no terminal. It never writes a migration; bun run db:generate stays the only way one is written.
const root = resolve(import.meta.dir, "../../..")
const dbPackage = join(root, "packages/db")
const schemaDir = join(dbPackage, "src/schema")
const drizzleKit = join(dbPackage, "node_modules/.bin/drizzle-kit")
const TIMEOUT_MS = 120_000
const FIX = "run bun run db:generate"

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

export const missingMigration = async (db = dbPackage): Promise<string | undefined> => {
  const migrations = join(db, "drizzle")
  mkdirSync(join(root, ".generated"), { recursive: true })
  const scratch = mkdtempSync(join(root, ".generated/drizzle-check-"))
  try {
    cpSync(migrations, scratch, { recursive: true })
    const proc = Bun.spawn(
      [
        drizzleKit,
        "generate",
        "--dialect",
        "postgresql",
        "--schema",
        "src/schema",
        "--out",
        relative(db, scratch),
      ],
      { cwd: db, stderr: "pipe", stdin: "ignore", stdout: "pipe", timeout: TIMEOUT_MS },
    )
    const [out, err, status] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ])
    if (proc.signalCode)
      return `drizzle-kit generate timed out, so the schema changed with no migration (it may ask about a rename); ${FIX}`
    if (status !== 0) return `drizzle-kit generate failed (${status}):\n${err || out}`
    if (newFiles(list(migrations), list(scratch)).length)
      return `the schema changed with no migration; ${FIX}`
    if (!out.includes("No schema changes"))
      return `drizzle-kit could not tell whether the schema changed (a rename prompt needs a terminal); ${FIX}`
  } finally {
    rmSync(scratch, { force: true, recursive: true })
  }
}

if (import.meta.main) {
  await syncFiles(
    [{ path: join(schemaDir, "index.ts"), want: indexText(readdirSync(schemaDir)) }],
    { fix: "bun run sync" },
  )
  const problem = checkMode() ? await missingMigration() : undefined
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
}
