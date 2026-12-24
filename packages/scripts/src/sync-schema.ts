import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs"

import { join, relative, resolve } from "pathe"

import { syncFiles } from "./lib/generated"

// WHY: writes packages/db/src/schema/index.ts as one export per schema file, and with --check fails when a schema edit has no migration: it copies packages/db/drizzle to a scratch folder and runs drizzle-kit generate into the copy, which reads only the schema and the snapshot and never connects to a database, so its flags stand in for drizzle.config.ts, which would load the env. Only drizzle-kit's own "No schema changes" passes, since it exits 0 after refusing a rename prompt with no terminal. It never writes a migration; bun run db:generate stays the only way one is written.
const root = resolve(import.meta.dir, "../../..")
const dbPackage = join(root, "packages/db")
const schemaDir = join(dbPackage, "src/schema")
const drizzleKit = join(dbPackage, "node_modules/.bin/drizzle-kit")
const TIMEOUT_MS = 120_000
const FIX = "run bun run db:generate"

const list = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String)

// WHY: drizzle-kit reads the files right in the folder and what index.ts exports, the first of two equal names alone, so a line lost here, or put below a new one, can get its table a DROP TABLE from the next db:generate
const indexText = (index: string): string => {
  const tables = list(schemaDir)
    .filter((file) => file.endsWith(".ts") && file !== "index.ts")
    .map((file) =>
      file
        .slice(0, -3)
        .replaceAll("\\", "/")
        .replace(/\/index$/, ""),
    )
    .sort()
  const own = existsSync(index) ? readFileSync(index, "utf8").trim().split(/\r?\n/) : []
  const nameIn = (line: string) =>
    /^export \* from ["'](?:@\/schema|\.)\/(.+?)(?:\/index)?(?:\.[jt]s)?["']/.exec(line)?.[1]
  const kept = own.filter((line) => !nameIn(line) || tables.includes(nameIn(line) ?? ""))
  const listed = kept.map(nameIn)
  const added = tables
    .filter((name) => !listed.includes(name))
    .map((name) => `export * from "@/schema/${name}"`)
  return `${[...kept, ...added].join("\n").trim()}\n`
}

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
      return `drizzle-kit generate timed out after ${TIMEOUT_MS / 1000} s; ${FIX}`
    if (status !== 0) return `drizzle-kit generate failed (${status}):\n${err || out}`
    const before = list(migrations)
    if (list(scratch).some((file) => !before.includes(file)))
      return `the schema changed with no migration; ${FIX}`
    if (!out.includes("No schema changes"))
      return `drizzle-kit could not tell whether the schema changed (a rename prompt needs a terminal); ${FIX}`
  } finally {
    rmSync(scratch, { force: true, recursive: true })
  }
}

if (import.meta.main) {
  const index = join(schemaDir, "index.ts")
  await syncFiles([{ path: index, want: indexText(index) }], { fix: "bun run sync" })
  const problem = process.argv.includes("--check") ? await missingMigration() : undefined
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
}
