import { expect, test } from "bun:test"

import { join } from "pathe"

import { scripts } from "../../../web/next/package.json"
import { tmpDir } from "../../tmp"

const app = tmpDir("web-start")

// WHY: a build restored from Turbo's cache leaves the pages an older build's server stored, and Next.js names them with no build id, so the new server would send them.
test("start drops the pages an older build's server stored, and keeps the build's own", async () => {
  const server = join(app, ".next/standalone/web/next")
  const stored = join(server, ".next/server/route-cache/APP_PAGE/0/$/docs.html")
  const built = join(server, ".next/server/app/docs.html")
  await Bun.write(join(app, "package.json"), JSON.stringify({ scripts: { start: scripts.start } }))
  await Bun.write(stored, "older build")
  await Bun.write(built, "this build")
  await Bun.write(
    join(server, "server.js"),
    `for (const page of ${JSON.stringify([stored, built])}) console.log(await Bun.file(page).exists())`,
  )
  const run = Bun.spawnSync([process.execPath, "run", "start"], { cwd: app, stderr: "pipe" })
  expect(run.stdout.toString().trim().split(/\s+/)).toEqual(["false", "true"])
})
