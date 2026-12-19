import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../api/hono")
const AUTH = join(import.meta.dir, "../../../../packages/auth")

// WHY: the probe resolves @packages/auth/hono the way the API does, through its export and built dist.
const PROBE = `
import { Hono } from "hono"
import { authMiddleware, requireConsoleRole } from "@packages/auth/hono"

const app = new Hono()
  .use("/member/*", authMiddleware)
  .get("/member/x", (c) => c.text("ok"))
  .use("/admin/*", requireConsoleRole("admin"))
  .get("/admin/x", (c) => c.text("ok"))
const out = {
  admin: (await app.request("/admin/x")).status,
  member: (await app.request("/member/x")).status,
}
console.log(JSON.stringify(out))
`

const probe = async (source: string) => {
  const proc = Bun.spawn([process.execPath, "-e", source], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_TRUSTED_ORIGINS: "https://app.example",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  expect(err).toBe("")
  expect(code).toBe(0)
  return JSON.parse(out.trim().split("\n").at(-1)!)
}

test("@packages/auth/hono's guards answer 401 to a request with no session", async () => {
  expect(await probe(PROBE)).toEqual({ admin: 401, member: 401 })
})

// WHY: the guards throw a plain HTTPException, so the API's errorHandler must still answer the ApiError envelope the routes answered before the guards moved.
const BODIES = `
import { auth } from "@packages/auth"
import { authMiddleware, requireConsoleRole } from "@packages/auth/hono"
import { Hono } from "hono"
import { ApiError, errorHandler } from "./src/lib/error"

const body = async (app) => (await app.request("/x")).text()
const guarded = (guard) => new Hono().onError(errorHandler).use("/*", guard).get("/x", (c) => c.text("ok"))
const thrown = (err) => new Hono().onError(errorHandler).get("/x", () => { throw err })

const unauthorized = [await body(guarded(authMiddleware)), await body(thrown(new ApiError(401, "UNAUTHORIZED", "Unauthorized")))]
auth.api.getSession = async () => ({ session: { userId: "u1" }, user: { id: "u1", role: "user" } })
const forbidden = [await body(guarded(requireConsoleRole("admin"))), await body(thrown(new ApiError(403, "FORBIDDEN", "Console access required")))]
console.log(JSON.stringify({ forbidden, unauthorized }))
`

test("the guards' 401 and 403 bodies are byte-identical to the API's ApiError envelope", async () => {
  const unauthorized = '{"error":{"code":"UNAUTHORIZED","message":"Unauthorized"}}'
  const forbidden = '{"error":{"code":"FORBIDDEN","message":"Console access required"}}'
  expect(await probe(BODIES)).toEqual({
    forbidden: [forbidden, forbidden],
    unauthorized: [unauthorized, unauthorized],
  })
})

const externalImports = async (entry: string) => {
  const built = await Bun.build({
    entrypoints: [join(AUTH, "dist", entry)],
    packages: "external",
    target: "bun",
  })
  expect(built.success).toBe(true)
  return new Bun.Transpiler({ loader: "js" })
    .scanImports(await built.outputs[0]!.text())
    .map((found) => found.path)
}

test("the hono entry's import graph reaches neither next nor react, so the API bundle carries no next", async () => {
  const imports = await externalImports("hono.mjs")
  expect(imports).toContain("hono/factory")
  expect(imports.filter((path) => /^(next|react)(\/|$)/.test(path))).toEqual([])
})

test("the next entry imports the workspace packages that hold config, so the app shares one copy", async () => {
  const next = await externalImports("next.mjs")
  expect(next).toContain("@packages/config/site")
  expect(next).toContain("@packages/env/web-next")
})

test("no API source imports the next entry", async () => {
  const offenders: string[] = []
  for await (const path of new Bun.Glob("src/**/*.ts").scan({ cwd: API })) {
    if ((await Bun.file(join(API, path)).text()).includes("@packages/auth/next"))
      offenders.push(path)
  }
  expect(offenders).toEqual([])
})
