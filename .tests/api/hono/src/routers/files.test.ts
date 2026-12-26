import { expect, test } from "bun:test"
import { readdirSync } from "node:fs"

import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

const PROBE = `
import { auth } from "@packages/auth"
import { db } from "@packages/db"
import sharp from "sharp"
import { routes } from "./src/index"

auth.api.getSession = async () => ({
  headers: new Headers(),
  response: { session: { userId: "gone" }, user: { id: "gone" } },
})
db.transaction = async () => {
  const [folder] = await Array.fromAsync(new Bun.Glob("**/*.webp").scan(process.env.FILES_DIR))
  console.log("stored " + folder?.startsWith("user/gone/user-avatar/"))
  throw new Error("no such user")
}
const picture = await sharp({ create: { background: "#000", channels: 3, height: 9, width: 9 } }).png().toBuffer()
const body = new FormData()
body.set("preset", "user-avatar")
body.set("file", new Blob([picture]), "me.png")
const { status } = await routes.request("/api/v1/files", { body, method: "POST" })
console.log("status " + status)
`

test("an upload whose account is gone by then leaves no stored file", async () => {
  const dir = tmpDir("late-upload")
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: fromRoot("api/hono"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      FILES_DIR: dir,
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "ignore",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  expect(out).toContain("stored true")
  expect(out).toContain("status 500")
  const left = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  expect(left).toEqual([])
})
