import { rm } from "node:fs/promises"

import { join } from "pathe"

import { shadcnPaths } from "@/shadcn-conform"

// Rescaffolds web/next's shadcn components, then reapplies sync-shadcn-customize.ts and formats. Runs from the repo root (cwd).

// sync-shadcn-customize.ts reads every change after the CLI runs as the CLI's own, restoring some and rewriting the rest, so the sync starts from a clean tree.
const dirty = Bun.spawnSync(["git", "status", "--porcelain"])
if (dirty.exitCode !== 0) process.exit(dirty.exitCode ?? 1)
if (dirty.stdout.length) {
  console.error(
    "sync:shadcn: the tree has uncommitted changes, which the sync would take as its own. Commit or stash them first:",
  )
  console.error(dirty.stdout.toString().trimEnd())
  process.exit(1)
}

const run = (cmd: string[], cwd = ".") => {
  const { exitCode } = Bun.spawnSync(cmd, { cwd, stdio: ["inherit", "inherit", "inherit"] })
  if (exitCode !== 0) process.exit(exitCode ?? 1)
}

const WEB = "web/next"
const { components, ui } = await shadcnPaths(WEB)
await rm(components, { force: true })
await rm(ui, { force: true, recursive: true })
run(
  ["bunx", "shadcn@latest", "init", "--template", "next", "--preset", "a16C8", "--base", "base"],
  WEB,
)
run(["bunx", "shadcn@latest", "add", "-a", "--overwrite"], WEB)
run(["bun", join(import.meta.dir, "sync-shadcn-customize.ts")])
run(["bun", "run", "format"])
