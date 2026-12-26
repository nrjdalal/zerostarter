import { expect, test } from "bun:test"

import { fromRoot } from "../../../root"

// WHY: the app's own hooks, with `databaseHooks.user` so a check on every new account fails here, a database in memory, and a provider the app does not have
const PROBE = `
import { auth } from "@packages/auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

const picture = "https://pictures.example.com/ada.png"
const db = { account: [], session: [], user: [], verification: [] }
const app = betterAuth({
  baseURL: "http://localhost:4000",
  database: memoryAdapter(db),
  databaseHooks: { user: auth.options.databaseHooks.user },
  hooks: auth.options.hooks,
  secret: "test-only-made-up-secret-0123456789abcdef",
  socialProviders: {
    discord: {
      clientId: "id",
      clientSecret: "secret",
      getUserInfo: async () => ({
        data: { id: "1" },
        user: { id: "1", email: "ada@example.com", emailVerified: true, image: picture, name: "Ada" },
      }),
      verifyIdToken: async () => true,
    },
  },
})

const post = async (path, body, cookie = "") => {
  const headers = { "content-type": "application/json", cookie, origin: "http://localhost:4000" }
  const init = { body: JSON.stringify(body), headers, method: "POST" }
  return app.handler(new Request("http://localhost:4000/api/auth" + path, init))
}

const signIn = await post("/sign-in/social", { idToken: { token: "token" }, provider: "discord" })
const cookie = signIn.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ")
const out = { signIn: [signIn.status, db.user[0]?.image], updates: [] }
for (const body of JSON.parse(process.env.UPDATES)) {
  const res = await post("/update-user", body, cookie)
  out.updates.push([res.status, (await res.json()).message, db.user[0].image])
}
console.log(JSON.stringify(out))
`

const GITHUB = "https://avatars.githubusercontent.com/made-up.png"
const GOOGLE = "https://lh3.googleusercontent.com/a/x"
const PROVIDER = "https://pictures.example.com/ada.png"

test("a profile update takes a picture address only from a listed host, and a sign-in keeps its provider's", async () => {
  const refusedHost = (host: string) => `Pictures from ${host} are not allowed.`
  const REFUSED_ADDRESS = "This picture address is not allowed."
  // KEEP ORDER: each update sees the picture the one before it left
  const cases = [
    [{ name: "Ada L" }, 200, undefined, PROVIDER],
    [{ image: PROVIDER }, 400, refusedHost("pictures.example.com"), PROVIDER],
    [{ image: GITHUB }, 200, undefined, GITHUB],
    [{ image: GOOGLE }, 200, undefined, GOOGLE],
    [{ image: "http://lh3.googleusercontent.com/a/x" }, 400, REFUSED_ADDRESS, GOOGLE],
    [{ image: "https://lh3.googleusercontent.com:8443/a/x" }, 400, REFUSED_ADDRESS, GOOGLE],
    [{ image: `blob:${GOOGLE}` }, 400, REFUSED_ADDRESS, GOOGLE],
    [{ image: "foo://bar/x" }, 400, refusedHost("bar"), GOOGLE],
    [{ image: "https:avatars.githubusercontent.com/made-up.png" }, 200, undefined, GITHUB],
    [{ image: "/me.png" }, 400, REFUSED_ADDRESS, GITHUB],
    [{ image: [GOOGLE] }, 400, REFUSED_ADDRESS, GITHUB],
    [{ image: null }, 200, undefined, null],
  ] as const
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: fromRoot("packages/auth"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      UPDATES: JSON.stringify(cases.map(([body]) => body)),
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  expect(await proc.exited, stderr).toBe(0)
  const out = JSON.parse(stdout.trim().split("\n").at(-1)!)
  expect(out.signIn).toEqual([200, PROVIDER])
  expect(out.updates).toEqual(
    cases.map(([, status, message, image]) => [status, message ?? null, image]),
  )
  // WHY: the person reads this answer, so it names no file and no constant
  for (const [, message] of out.updates) expect(message ?? "").not.toMatch(/[A-Z]_[A-Z]|\/|\.ts\b/)
})

// WHY: the app's own auth and driver, with the one call that reaches Postgres answering no rows and keeping its statement
const STATEMENTS = `
import { auth } from "@packages/auth"
import { db } from "@packages/db"
import { makeSignature } from "better-auth/crypto"

const statements = []
db.$client.unsafe = (statement) => {
  statements.push(statement)
  const rows = Promise.resolve([])
  return Object.assign(rows, { values: () => rows })
}
const { authCookies, secret } = await auth.$context
const signed = encodeURIComponent("token." + (await makeSignature("token", secret)))
const headers = new Headers({ cookie: authCookies.sessionToken.name + "=" + signed })
await auth.api.getSession({ headers })
console.log(JSON.stringify(statements))
`

test("a session read asks for the session and its person in one statement", async () => {
  const proc = Bun.spawn([process.execPath, "-e", STATEMENTS], {
    cwd: fromRoot("packages/auth"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  expect(await proc.exited, stderr).toBe(0)
  const statements: string[] = JSON.parse(stdout.trim().split("\n").at(-1)!)
  expect(statements).toHaveLength(1)
  expect(statements[0]).toContain('from "session"')
  expect(statements[0]).toContain('from "user"')
})
