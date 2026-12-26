import { readdirSync } from "node:fs"

import { join, resolve } from "pathe"

// WHY: a generator is a sync-<name>.ts (or skills-manager.ts) that writes its files, and with --check writes nothing and exits 1 on drift; sync-deps and sync-shadcn install packages and rewrite components, so they are not generators.
const SKIPPED = ["sync-deps.ts", "sync-shadcn.ts"]

export const generators = (dir: string): string[] =>
  readdirSync(dir)
    .filter(
      (name) =>
        (/^sync-.+\.ts$/.test(name) || name === "skills-manager.ts") && !SKIPPED.includes(name),
    )
    .sort()

if (import.meta.main) {
  const args = process.argv.slice(2)
  const dir = resolve(args.find((arg) => !arg.startsWith("-")) ?? import.meta.dir)
  const flags = args.filter((arg) => arg.startsWith("-"))
  const check = flags.includes("--check")
  // WHY: checks run at once, so each one's output is held until its turn, while a write prints as it goes
  const output = check ? "pipe" : "inherit"
  const start = (name: string) =>
    Bun.spawn([process.execPath, join(dir, name), ...flags], {
      cwd: resolve(import.meta.dir, "../../.."),
      stderr: output,
      stdout: output,
    })
  const failed: string[] = []
  const names = generators(dir)
  // WHY: a check writes no file another one reads, so all run at once, while a write waits for the one before it
  const checks = check ? names.map(start) : []
  for (const [i, name] of names.entries()) {
    const run = checks[i] ?? start(name)
    const [out, err, status] = await Promise.all([
      new Response(run.stdout).text(),
      new Response(run.stderr).text(),
      run.exited,
    ])
    process.stdout.write(out)
    process.stderr.write(err)
    if (status !== 0) failed.push(name)
  }
  if (failed.length) {
    console.error(`sync failed: ${failed.join(", ")}`)
    process.exit(1)
  }
}
