import { expect, test } from "bun:test"

import { probe } from "../../../probe"
import { fromRoot } from "../../../root"

// WHY: the app's own hooks, with `databaseHooks.user` so a check on every new account fails here, a database in memory, and a provider the app does not have
const PROBE = `
import { auth } from "@packages/auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { organization } from "better-auth/plugins"

const picture = "https://pictures.example.com/ada.png"
const db = { account: [], member: [], organization: [], session: [], user: [], verification: [] }
const app = betterAuth({
  baseURL: "http://localhost:4000",
  database: memoryAdapter(db),
  databaseHooks: { user: auth.options.databaseHooks.user },
  emailAndPassword: { enabled: true },
  hooks: auth.options.hooks,
  plugins: [organization()],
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
const out = { answers: [], signIn: [signIn.status, db.user[0]?.image] }
for (const [path, body] of JSON.parse(process.env.REQUESTS)) {
  const res = await post(path, body, cookie)
  const organizations = db.organization.map(({ logo, name }) => [name, logo ?? null])
  const users = db.user.map(({ image, name }) => [name, image ?? null])
  out.answers.push([res.status, (await res.json()).message ?? null, { organizations, users }])
}
console.log(JSON.stringify(out))
`

const GITHUB = "https://avatars.githubusercontent.com/made-up.png"
const GOOGLE = "https://lh3.googleusercontent.com/a/x"
const PROVIDER = "https://pictures.example.com/ada.png"

const refusedHost = (host: string) => `Can't use pictures from ${host}.`
const REFUSED_ADDRESS = "Can't use this picture."

type Rows = [name: string, picture: string | null][]
type Post = [path: string, body: object]
type Answer = [status: number, message: string | null, { organizations: Rows; users: Rows }]

const run = async (requests: Post[]) => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: fromRoot("packages/auth"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      REQUESTS: JSON.stringify(requests),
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
  const out: { answers: Answer[]; signIn: [number, string] } = JSON.parse(
    stdout.trim().split("\n").at(-1)!,
  )
  expect(out.signIn).toEqual([200, PROVIDER])
  return out.answers
}

test("a profile update takes a picture address only from a listed host, and a sign-in keeps its provider's", async () => {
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
  const answers = await run(cases.map(([body]) => ["/update-user", body]))
  expect(answers.map(([status, message, { users }]) => [status, message, users[0]?.[1]])).toEqual(
    cases.map(([, status, message, image]) => [status, message ?? null, image]),
  )
  // WHY: the person reads this answer, so it names no file and no constant
  for (const [, message] of answers) expect(message ?? "").not.toMatch(/[A-Z]_[A-Z]|\/|\.ts\b/)
})

test("an email sign-up takes a picture address only from a listed host", async () => {
  const signUp = (name: string, image?: string): Post => [
    "/sign-up/email",
    { name, email: `${name}@example.com`, image, password: "made-up-password" },
  ]
  const answers = await run([
    signUp("unlisted", PROVIDER),
    signUp("path", "/me.png"),
    signUp("listed", "https:avatars.githubusercontent.com/made-up.png"),
    signUp("none"),
  ])
  expect(answers.map(([status, message]) => [status, message])).toEqual([
    [400, refusedHost("pictures.example.com")],
    [400, REFUSED_ADDRESS],
    [200, null],
    [200, null],
  ])
  expect(answers.at(-1)![2].users).toEqual([
    ["Ada", PROVIDER],
    ["listed", GITHUB],
    ["none", null],
  ])
})

test("an organization takes a logo address only from a listed host", async () => {
  const create = (logo: string): Post => [
    "/organization/create",
    { name: "Team", logo, slug: "team" },
  ]
  const update = (data: object): Post => ["/organization/update", { data }]
  // KEEP ORDER: each request sees the logo the one before it left
  const cases: [Post, status: number, message: string | null, organizations: Rows][] = [
    [create(PROVIDER), 400, refusedHost("pictures.example.com"), []],
    [create("data:image/png;base64,AA=="), 400, REFUSED_ADDRESS, []],
    [create(GITHUB), 200, null, [["Team", GITHUB]]],
    [update({ logo: PROVIDER }), 400, refusedHost("pictures.example.com"), [["Team", GITHUB]]],
    [update({ logo: "/logo.png" }), 400, REFUSED_ADDRESS, [["Team", GITHUB]]],
    [update({ name: "Team 2" }), 200, null, [["Team 2", GITHUB]]],
    [
      update({ name: "Team 3", logo: "https:lh3.googleusercontent.com/a/x" }),
      200,
      null,
      [["Team 3", GOOGLE]],
    ],
    [update({ logo: null }), 200, null, [["Team 3", null]]],
    [update({ logo: "" }), 200, null, [["Team 3", ""]]],
  ]
  const answers = await run(cases.map(([request]) => request))
  expect(
    answers.map(([status, message, { organizations }]) => [status, message, organizations]),
  ).toEqual(cases.map(([, ...answer]) => answer))
})

test.each([
  ["the first trusted origin that is not the API", "", "https://example.com/?error=state_mismatch"],
  ["HONO_WEB_URL", "https://web.example.com", "https://web.example.com/?error=state_mismatch"],
])("the library's error page sends a visitor home, to %s", async (_, webUrl, location) => {
  const probe = `
    import { auth } from "@packages/auth"
    const url = "https://api.example.com/api/auth/error?error=state_mismatch"
    const res = await auth.handler(new Request(url))
    console.log(JSON.stringify([res.status, res.headers.get("location")]))
  `
  const proc = Bun.spawn([process.execPath, "-e", probe], {
    cwd: fromRoot("packages/auth"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_APP_URL: "https://api.example.com",
      HONO_TRUSTED_ORIGINS: "https://api.example.com,https://example.com",
      HONO_WEB_URL: webUrl,
      NODE_ENV: "test",
      POSTGRES_URL: "postgres://localhost/none",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ])
  expect(await proc.exited, stderr).toBe(0)
  expect(JSON.parse(stdout.trim().split("\n").at(-1)!)).toEqual([302, location])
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

// WHY: the app's own hook on every new account, with a database in memory and a GitHub that is made up
const SIGN_INS = `
import { auth } from "@packages/auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

const origin = "http://localhost:4000"
const email = "ada@example.com"

const signIn = async ({ accountId, address, route }) => {
  const now = new Date()
  const db = { account: [], session: [], user: [], verification: [] }
  if (accountId) {
    const dates = { createdAt: now, updatedAt: now }
    db.user.push({ ...dates, email, emailVerified: true, id: "1", name: "Ada" })
    db.account.push({ ...dates, accountId, id: "1", providerId: "github", userId: "1" })
  }
  const answers = {
    "https://api.github.com/user": () => Response.json({ email, id: 7, login: "ada", name: "Ada" }),
    "https://api.github.com/user/emails": () =>
      address === "unread"
        ? Response.json({ message: "Resource not accessible by integration" }, { status: 403 })
        : Response.json([{ email, primary: true, verified: address === "confirmed" }]),
    "https://github.com/login/oauth/access_token": () =>
      Response.json({ access_token: "token", token_type: "bearer" }),
  }
  globalThis.fetch = async (input) => answers[String(input.url ?? input)]()
  const log = []
  console.error = (...parts) => log.push(parts.join(" "))
  const { logger, onAPIError } = auth.options
  const app = betterAuth({
    baseURL: origin,
    database: memoryAdapter(db),
    databaseHooks: { user: auth.options.databaseHooks.user },
    logger,
    onAPIError,
    secret: "test-only-made-up-secret-0123456789abcdef",
    socialProviders: {
      github: { clientId: "id", clientSecret: "secret", verifyIdToken: async () => true },
    },
  })
  const post = (body) => {
    const headers = { "content-type": "application/json", origin }
    const init = { body: JSON.stringify({ ...body, provider: "github" }), headers, method: "POST" }
    return app.handler(new Request(origin + "/api/auth/sign-in/social", init))
  }
  const cookies = (res) => res.headers.getSetCookie().map((line) => line.split(";")[0])
  let res
  if (route === "ID token") res = await post({ idToken: { accessToken: "token", token: "token" } })
  else {
    const start = await post({ callbackURL: "/dashboard", errorCallbackURL: "/" })
    const state = new URL((await start.json()).url).searchParams.get("state")
    const headers = { cookie: cookies(start).join("; ") }
    const url = origin + "/api/auth/callback/github?code=code&state=" + state
    res = await app.handler(new Request(url, { headers }))
  }
  const answer = [res.status, res.headers.get("location") ?? (await res.text())]
  const names = cookies(res).map((cookie) => cookie.replace(/=.+/, ""))
  return { answer: [...answer, names], log, rows: [db.user, db.account, db.session].map((rows) => rows.length) }
}
const out = []
for (const each of JSON.parse(process.env.SIGN_INS)) out.push(await signIn(each))
console.log(JSON.stringify(out))
`

type SignIn = {
  accountId?: string
  address: "confirmed" | "unconfirmed" | "unread"
  route?: "ID token"
}
type Outcome = {
  answer: [status: number, body: string, cookies: string[]]
  log: string[]
  rows: number[]
}

const signIns = async (...requests: SignIn[]): Promise<Outcome[]> =>
  (await probe(SIGN_INS, { SIGN_INS: JSON.stringify(requests) })).answer

const REFUSED: Omit<Outcome, "rows"> = {
  answer: [302, "/?error=account_not_linked", ["better-auth.state="]],
  log: ["[Better Auth] account_not_linked"],
}
const REFUSED_TOKEN: typeof REFUSED = {
  answer: [401, `{"message":"account not linked","code":"OAUTH_LINK_ERROR"}`, []],
  log: [],
}

test.each<[string, SignIn, typeof REFUSED]>([
  ["the callback", { address: "unconfirmed" }, REFUSED],
  ["an ID token", { address: "unconfirmed", route: "ID token" }, REFUSED_TOKEN],
  ["an address list that can't be read", { address: "unread" }, REFUSED],
])(
  "sign-in takes only an address that the provider has confirmed: %s",
  async (_, request, refused) => {
    const outcomes = await signIns({ ...request, accountId: "8" }, request)
    expect(outcomes).toEqual([
      { ...refused, rows: [1, 1, 0] },
      { ...refused, rows: [0, 0, 0] },
    ])
  },
)

test.each<[string, SignIn, rows: number[]]>([
  [
    "a person who has signed in with that provider before",
    { accountId: "7", address: "unconfirmed" },
    [1, 1, 1],
  ],
  ["a new person with a confirmed address", { address: "confirmed" }, [1, 1, 1]],
])("sign-in lets in %s", async (_, request, rows) => {
  const [outcome] = await signIns(request)
  expect(outcome!.answer.slice(0, 2)).toEqual([302, "/dashboard"])
  expect(outcome!.rows).toEqual(rows)
})
