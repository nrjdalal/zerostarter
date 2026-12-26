import { expect, test } from "bun:test"

import { probe } from "../../../probe"

// WHY: the app's own hooks, over a database in memory
const PROBE = `
import { auth } from "@packages/auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { APIError } from "better-auth/api"

const db = { account: [], session: [], user: [], verification: [] }
const { ended, fails, one, refused, signedOut } = JSON.parse(process.env.CASE)
const app = betterAuth({
  baseURL: "http://localhost:4000",
  database: (options) => {
    const adapter = memoryAdapter(db)(options)
    const deleteMany = () => Promise.reject(new Error("no connection"))
    return fails ? { ...adapter, deleteMany } : adapter
  },
  databaseHooks: {
    session: { delete: { before: async () => { if (refused) throw new APIError("FORBIDDEN") } } },
  },
  emailAndPassword: { enabled: true },
  hooks: auth.options.hooks,
  onAPIError: auth.options.onAPIError,
  secret: "test-only-made-up-secret-0123456789abcdef",
})
const post = (path, body, cookie = "") => {
  const headers = { "content-type": "application/json", cookie, origin: "http://localhost:4000" }
  const init = { body: JSON.stringify(body), headers, method: "POST" }
  return app.handler(new Request("http://localhost:4000/api/auth" + path, init))
}
const signUp = async (name) => {
  const person = { email: name + "@example.com", name, password: "made-up-password" }
  const res = await post("/sign-up/email", person)
  const own = db.session.at(-1)
  for (let i = 0; i < 250; i++)
    db.session.push({ ...own, id: name + i, token: name + i })
  return { cookie: res.headers.getSetCookie().map((line) => line.split(";")[0]).join("; "), own }
}
const ada = await signUp("ada")
const grace = await signUp("grace")
if (ended) db.session.splice(db.session.indexOf(ada.own), 1)
const [path, body] = one ? ["/revoke-session", { token: "ada0" }] : ["/revoke-other-sessions", {}]
const status = await post(path, body, signedOut ? "" : ada.cookie).then(
  (res) => res.status,
  (error) => error.message,
)
const left = ({ own }) => db.session.filter(({ userId }) => userId === own.userId)
console.log(JSON.stringify({
  ada: left(ada).length,
  current: left(ada).some(({ token }) => token === ada.own.token),
  grace: left(grace).length,
  status,
}))
`

type Case = {
  ended?: boolean
  fails?: boolean
  one?: boolean
  refused?: boolean
  signedOut?: boolean
}

const press = async (made: Case = {}) => (await probe(PROBE, { CASE: JSON.stringify(made) })).answer

test("Log out others logs out every other device of the person alone", async () => {
  expect(await press()).toEqual({ ada: 1, current: true, grace: 251, status: 200 })
})

test("Log out logs out one device alone", async () => {
  expect(await press({ one: true })).toEqual({ ada: 250, current: true, grace: 251, status: 200 })
})

test("Log out others logs out nobody without a session", async () => {
  expect(await press({ signedOut: true })).toEqual({
    ada: 251,
    current: true,
    grace: 251,
    status: 401,
  })
})

test("Log out others logs out nobody with a session that has ended", async () => {
  expect(await press({ ended: true })).toEqual({
    ada: 250,
    current: false,
    grace: 251,
    status: 401,
  })
})

test("Log out others logs out nobody when the call is refused", async () => {
  expect(await press({ refused: true })).toEqual({
    ada: 251,
    current: true,
    grace: 251,
    status: 403,
  })
})

test("Log out others answers an error when it cannot log out a device", async () => {
  const { current, status } = await press({ fails: true })
  expect(current).toBe(true)
  expect(status).toBe("no connection")
})
