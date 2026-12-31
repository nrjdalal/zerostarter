import { expect, test } from "bun:test"
import { readdirSync } from "node:fs"

import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

const PROBE = `
import { auth } from "@packages/auth"
import { db } from "@packages/db"
import { files } from "@packages/files"
import sharp from "sharp"
import { routes } from "./src/index"

auth.api.getSession = async () => ({
  headers: new Headers(),
  response: { session: { userId: "gone" }, user: { id: "gone" } },
})
const { adapter } = files
const store = adapter.upload.bind(adapter)
adapter.upload = async (key, ...rest) => {
  if (key.endsWith(process.env.REFUSED)) throw new Error("the storage is full")
  return store(key, ...rest)
}
db.transaction = async () => {
  const [key] = await Array.fromAsync(new Bun.Glob("**/*.webp").scan(process.env.FILES_DIR))
  console.log("key " + key)
  throw new Error("no such user")
}
const picture = await sharp({ create: { background: "#000", channels: 3, height: 9, width: 9 } }).png().toBuffer()
const body = new FormData()
body.set("preset", "user-avatar")
body.set("file", new Blob([picture]), process.env.FILE_NAME)
const { status } = await routes.request("/api/v1/files", { body, method: "POST" })
console.log("status " + status)
`

const failedUpload = async (name: string, refused = "nothing") => {
  const dir = tmpDir("late-upload")
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: fromRoot("api/hono"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      FILE_NAME: name,
      FILES_DIR: dir,
      NODE_ENV: "test",
      REFUSED: refused,
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "ignore",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  expect(out).toContain("status 500")
  const left = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  return { key: out.match(/^key (.+)$/m)?.[1], left }
}

test("an upload's key holds only the user's id, the preset and a new id, whatever the file's name", async () => {
  const { key } = await failedUpload("../other/me.png")
  expect(key).toMatch(/^user\/gone\/user-avatar\/[\da-f-]{36}\.webp$/)
})

test("an upload whose account is gone by then leaves no stored file", async () => {
  expect((await failedUpload("me.png")).left).toEqual([])
})

test("an upload the storage takes only half of leaves no stored file", async () => {
  expect(await failedUpload("me.png", ".avif")).toEqual({ key: undefined, left: [] })
})
