import { rm } from "node:fs/promises"

import { join } from "pathe"

import { shadcnPaths } from "@/shadcn-conform"

// Rescaffolds web/next's shadcn components, then reapplies shadcn-customize.ts and formats. Runs from the repo root (cwd).

// shadcn init and add -a rewrite these paths, and shadcn-customize.ts resets some to HEAD. An uncommitted change here can be lost, so the script stops.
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
run(["bun", join(import.meta.dir, "shadcn-customize.ts")])
run(["bun", "run", "format"])
