import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test"

import { SQL } from "bun"

import { probe } from "../../../probe"
import { fromRoot, root } from "../../../root"
import { openDisposable, POSTGRES_URL } from "../../../stack"

const ADA = "ada@example.com"

// WHY: the app's own auth on a database of its own, a person made as a mail sign-in makes one, and a Google that is made up and gives the code back as its token.
const PROBE = `
globalThis.fetch = async (_url, init) =>
  Response.json({ id_token: new URLSearchParams(String(init.body)).get("code") })
const { auth } = await import("@packages/auth")
const url = "http://localhost:4000/api/auth"
const signIn = async (claims) => {
  const google = { email: "${ADA}", email_verified: true, sub: "google-ada", ...claims }
  const headers = { "content-type": "application/json", origin: "http://localhost:3000" }
  const body = JSON.stringify({ callbackURL: "http://localhost:3000/dashboard", provider: "google" })
  const start = await auth.handler(new Request(url + "/sign-in/social", { body, headers, method: "POST" }))
  const query = new URLSearchParams({
    code: "made." + Buffer.from(JSON.stringify(google)).toString("base64url") + ".up",
    state: new URL((await start.json()).url).searchParams.get("state"),
  })
  const cookie = start.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ")
  const back = await auth.handler(new Request(url + "/callback/google?" + query, { headers: { cookie } }))
  return new URL(back.headers.get("location")).pathname
}
const { byMail, google } = JSON.parse(process.env.STEPS)
const out = []
if (byMail) {
  const { internalAdapter } = await auth.$context
  await internalAdapter.createUser({ email: "${ADA}", emailVerified: true, name: "" })
}
for (const claims of google) out.push(await signIn(claims))
console.log(JSON.stringify(out))
process.exit()
`

describe.skipIf(!POSTGRES_URL)("packages/auth/src/google-name.ts", () => {
  const name = `google_name_${crypto.randomUUID().replaceAll("-", "")}`
  const url = POSTGRES_URL ? Object.assign(new URL(POSTGRES_URL), { pathname: name }).href : ""
  const sql = new SQL(url || "postgres://localhost/none")
  let server: Bun.SQL

  const run = async (byMail: boolean, ...google: object[]): Promise<string[]> => {
    const env = {
      GOOGLE_CLIENT_ID: "made-up",
      GOOGLE_CLIENT_SECRET: "made-up",
      HONO_APP_URL: "http://localhost:4000",
      HONO_TRUSTED_ORIGINS: "http://localhost:3000",
      POSTGRES_URL: url,
      STEPS: JSON.stringify({ byMail, google }),
    }
    return (await probe(PROBE, env)).answer
  }
  const names = async () => (await sql`select name from "user" order by email`.values()).flat()

  beforeAll(async () => {
    server = await openDisposable()
    const env = { ...process.env, NODE_ENV: undefined }
    await Bun.$`bun x turbo run build ${"--filter=./packages/*"}`.cwd(root).env(env).quiet()
    await server.unsafe(`create database ${name}`)
    await Bun.$`bun x drizzle-kit migrate`
      .cwd(fromRoot("packages/db"))
      .env({ ...process.env, POSTGRES_URL: url })
      .quiet()
  }, 120_000)

  beforeEach(async () => {
    await sql`truncate "user", verification cascade`
  })

  afterAll(async () => {
    await sql.end()
    await server.unsafe(`drop database if exists ${name} with (force)`)
    await server.end()
  })

  test("a sign-in by mail makes no name from the email", async () => {
    await run(true)
    expect(await names()).toEqual([""])
  })

  test("a first sign-in with Google brings Google's", async () => {
    expect(await run(false, { name: "Ada Lovelace" })).toEqual(["/dashboard"])
    expect(await names()).toEqual(["Ada Lovelace"])
  })

  test("Google after mail fills an empty one, trimmed, and a later Google name changes nothing", async () => {
    expect(await run(true, { name: "  Ada Lovelace " }, { name: "Ada King" })).toEqual([
      "/dashboard",
      "/dashboard",
    ])
    expect(await names()).toEqual(["Ada Lovelace"])
  })

  test("Google after mail leaves the one that the person typed", async () => {
    await run(true)
    await sql`update "user" set name = 'ada'`
    expect(await run(false, { name: "Ada Lovelace" })).toEqual(["/dashboard"])
    expect(await names()).toEqual(["ada"])
  })

  test.each([
    ["of spaces", "   "],
    ["of 65 characters", "a".repeat(65)],
  ])("a name %s at Google leaves it empty", async (_, long) => {
    expect(await run(true, { name: long })).toEqual(["/dashboard"])
    expect(await names()).toEqual([""])
  })

  test("a name that cannot be saved stops no sign-in", async () => {
    await run(true)
    await sql`alter table "user" add constraint stuck check (name = '')`
    try {
      expect(await run(false, { name: "Ada Lovelace" })).toEqual(["/dashboard"])
    } finally {
      await sql`alter table "user" drop constraint stuck`
    }
  })

  test("a name of somebody else's Google account lands on their own account alone", async () => {
    await run(true)
    const grace = { email: "grace@example.com", sub: "google-grace" }
    await run(false, { ...grace, name: "" }, { ...grace, name: "Grace" })
    expect(await names()).toEqual(["", "Grace"])
  })

  test.each([
    ["an email that Google has not confirmed", {}, { email_verified: false }, [""]],
    ["a blocked person", { banned: true }, {}, [""]],
    ["a closed account", { delete_at: new Date(0) }, {}, []],
  ] as const)("a refused sign-in with Google, by %s, writes none", async (_, row, claims, left) => {
    await run(true)
    if (Object.keys(row).length) await sql`update "user" set ${sql(row)}`
    expect(await run(false, { name: "Mallory", ...claims })).not.toEqual(["/dashboard"])
    expect(await names()).toEqual([...left])
  })
})
