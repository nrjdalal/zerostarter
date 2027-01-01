import { afterEach, beforeEach, expect, mock, test } from "bun:test"

import { web } from "../../../../../../../../../root"

const DAY = 24 * 60 * 60 * 1000
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"

const session = (id: string, days: number, userAgent: string | null = MAC) => ({
  id,
  activeOrganizationId: "org",
  ipAddress: `address-${id}`,
  token: `token-${id}`,
  userAgent,
  updatedAt: new Date(Date.now() - days * DAY).toISOString(),
})

const nextHeaders = { ...(await import(web.resolve("next/headers"))) }
mock.module("next/headers", () => ({
  ...nextHeaders,
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ cookie: "session=s" }),
}))

process.env.SKIP_ENV_VALIDATION = "true"
const { default: Page } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/devices/page")

const listed = (sessions: ReturnType<typeof session>[], more = false) =>
  Response.json({ data: { more, sessions } })

let gate = session("current", 0)
let list: () => Response = () => listed([])
const realFetch = globalThis.fetch

beforeEach(() => {
  gate = session("current", 0)
  globalThis.fetch = (async (url: string | URL) =>
    String(url).includes("/api/v1/sessions")
      ? list()
      : Response.json({
          session: gate,
          user: { id: "ada", name: "Ada" },
        })) as unknown as typeof fetch
})

afterEach(() => {
  globalThis.fetch = realFetch
})

const sentToTheBrowser = async () => (await Page()).props.children.props

test("only the id, the name and the time of a session reach the browser", async () => {
  list = () => listed([session("phone", 2, "iPhone Safari/604.1"), session("old", 5)])
  expect(await sentToTheBrowser()).toEqual({
    current: "Chrome on macOS",
    more: false,
    others: [
      { id: "phone", name: "Safari on iPhone", lastUsed: "2 days ago" },
      { id: "old", name: "Chrome on macOS", lastUsed: "5 days ago" },
    ],
  })
})

test.each([
  ["Mozilla/5.0 (Windows NT 10.0) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0", "Edge on Windows"],
  [
    "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36 OPR/124.0.0.0",
    "Opera on Linux",
  ],
  ["Mozilla/5.0 (Linux; Android 16) Chrome/140.0.0.0 Mobile Safari/537.36", "Chrome on Android"],
  ["Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) CriOS/140.0 Safari/604.1", "Chrome on iPad"],
  ["Mozilla/5.0 (X11; CrOS x86_64) Chrome/140.0.0.0 Safari/537.36", "Chrome on ChromeOS"],
  ["curl/8.16.0", "Unknown device"],
  [null, "Unknown device"],
])("%s reads as %s", async (userAgent, name) => {
  gate = session("current", 0, userAgent)
  list = () => listed([])
  expect(await sentToTheBrowser()).toEqual({ current: name, more: false, others: [] })
})

test("this device comes from the current session, and a cut list says so", async () => {
  list = () => listed([session("phone", 2, "iPhone Safari/604.1")], true)
  expect(await sentToTheBrowser()).toEqual({
    current: "Chrome on macOS",
    more: true,
    others: [{ id: "phone", name: "Safari on iPhone", lastUsed: "2 days ago" }],
  })
})

test("a session that ended before the list was read sends the person to sign in", async () => {
  list = () => new Response("", { status: 401 })
  await expect(Page()).rejects.toMatchObject({
    digest: expect.stringContaining("/?error=signed_out"),
  })
})

test("an API that fails shows the page's error, never an empty list", async () => {
  list = () => new Response("", { status: 503 })
  await expect(Page()).rejects.toThrow("session read failed: 503")
})
