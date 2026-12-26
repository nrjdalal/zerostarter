import { cpSync, existsSync, rmSync } from "node:fs"

import { Glob } from "bun"
import { join, relative } from "pathe"

// WHY: next build's standalone output holds the server alone; bun run start and the Docker image serve that folder, and Vercel's build writes none.
export const copyStandaloneAssets = (app: string, root: string): boolean => {
  const server = join(app, ".next/standalone", relative(root, app))
  if (!existsSync(server)) return false
  cpSync(join(app, ".next/static"), join(server, ".next/static"), { recursive: true })
  if (existsSync(join(app, "public")))
    cpSync(join(app, "public"), join(server, "public"), { recursive: true })
  // WHY: a .nft.json lists the files a build copies; the server never reads one, and outputFileTracingExcludes does not reach them.
  for (const trace of new Glob("**/*.nft.json").scanSync({ cwd: join(server, ".next"), dot: true }))
    rmSync(join(server, ".next", trace))
  return true
}

if (import.meta.main) copyStandaloneAssets(process.cwd(), join(import.meta.dir, "../../.."))
