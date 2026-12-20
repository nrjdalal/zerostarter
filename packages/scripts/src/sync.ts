import { readdirSync } from "node:fs"

import { join, resolve } from "pathe"

import { isStarter } from "./check-comments"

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
  if (!(await isStarter(process.cwd()))) {
    console.log("sync: no .gitpickignore, so this is a fork, skipped")
    process.exit(0)
  }
  const args = process.argv.slice(2)
  const dir = resolve(args.find((arg) => !arg.startsWith("-")) ?? import.meta.dir)
  const flags = args.filter((arg) => arg.startsWith("-"))
  const failed: string[] = []
  for (const name of generators(dir)) {
    const run = Bun.spawnSync([process.execPath, join(dir, name), ...flags], {
      cwd: resolve(import.meta.dir, "../../.."),
      stderr: "inherit",
      stdout: "inherit",
    })
    if (run.exitCode !== 0) failed.push(name)
  }
  if (failed.length) {
    console.error(`sync failed: ${failed.join(", ")}`)
    process.exit(1)
  }
}
