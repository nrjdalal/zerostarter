import { expect, test } from "bun:test"

import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

const PROBE = `
import { routes } from "./src/index"

const out = {}
for (const origin of JSON.parse(process.env.ORIGINS)) {
  const headers = { "content-type": "application/json", cookie: "a=b", origin }
  const signIn = { callbackURL: origin + "/dashboard", provider: "none" }
  out[origin] = await Promise.all(
    [
      ["/api/auth/sign-in/social", { body: JSON.stringify(signIn), headers, method: "POST" }],
      ["/api/v1/files", { headers, method: "POST" }],
      ["/api/v1/admin/users/a", { body: "{}", headers, method: "PATCH" }],
    ].map(async ([path, init]) => (await routes.request(path, init)).status),
  )
}
console.log(JSON.stringify(out))
`

const API = "https://api.app.example"
const WEB = "https://app.example"
const PREVIEW = "https://app-git-my-branch.vercel.app"

// WHY: past the address, the sign-in finds no such provider (404), and a write finds nobody signed in (401).
const TAKEN = [404, 401, 401]
const REFUSED = [403, 403, 403]

test.each([
  ["the web's address, named by HONO_WEB_URL alone", API, WEB],
  ["a trusted address with a capital letter", "https://App.Example", undefined],
  ["a trusted address with its port", `${WEB}:443`, undefined],
  ["a trusted address with a path", `${WEB}/en`, undefined],
  ["a trusted address with a *", "https://*.example,https://app.*", undefined],
])("a sign-in and a write are both taken from %s", async (_, trusted, web) => {
  expect(await answers([WEB, API], trusted, web)).toEqual({ [API]: TAKEN, [WEB]: TAKEN })
})

test("a sign-in and a write are both refused from any other address", async () => {
  const others = ["https://example.com", "https://other.localhost", "null"]
  expect(await answers(others, `${WEB},myapp://`)).toEqual(
    Object.fromEntries(others.map((origin) => [origin, REFUSED])),
  )
})

test("an entry with a ? trusts only what it matches", async () => {
  const [matched, other] = ["https://example.com", "https://example.co"]
  expect(await answers([matched, other], "https://example.co?")).toEqual({
    [matched]: TAKEN,
    [other]: REFUSED,
  })
})

test("a Vercel preview signs in and writes only while its address is trusted", async () => {
  expect(await answers([PREVIEW], WEB)).toEqual({ [PREVIEW]: REFUSED })
  expect(await answers([PREVIEW], `${WEB},https://app-git-*.vercel.app`)).toEqual({
    [PREVIEW]: TAKEN,
  })
})

const answers = async (origins: string[], trusted: string, web = "") => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: fromRoot("api/hono"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      FILES_DIR: tmpDir("origins"),
      HONO_APP_URL: API,
      HONO_TRUSTED_ORIGINS: trusted,
      HONO_WEB_URL: web,
      // WHY: Better Auth checks no address while NODE_ENV is test.
      NODE_ENV: "development",
      ORIGINS: JSON.stringify(origins),
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  expect(await proc.exited, err).toBe(0)
  return JSON.parse(out.trim().split("\n").at(-1)!)
}
