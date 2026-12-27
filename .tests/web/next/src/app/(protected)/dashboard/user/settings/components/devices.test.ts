import { afterAll, beforeEach, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const DAY = 24 * 60 * 60 * 1000

const device = (id: string, days: number, userAgent: string | null) => ({
  id,
  token: `token-${id}`,
  userAgent,
  updatedAt: new Date(Date.now() - days * DAY).toISOString(),
})

const current = device(
  "current",
  0,
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
)
const phone = device(
  "phone",
  2,
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
)

let devices = [current]
let refuse = ""
let unreachable = ""
let sent: { body: unknown; path: string }[] = []

// WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the section's import.
const fetch = spyOn(globalThis, "fetch").mockImplementation(
  Object.assign(
    async (url: string | URL | Request, init?: RequestInit) => {
      const path = new URL(String(url)).pathname.split("/").pop()!
      if (path === unreachable) throw new TypeError("Failed to fetch")
      if (path === refuse) return Response.json({ message: "no" }, { status: 500 })
      if (path === "list-sessions") return Response.json(devices)
      if (!path.startsWith("revoke-")) return Response.json(null)
      const body = JSON.parse(String(init?.body))
      sent.push({ body, path })
      devices = devices.filter(({ id, token }) =>
        path === "revoke-session" ? token !== body.token : id === current.id,
      )
      return Response.json({ status: true })
    },
    { preconnect: globalThis.fetch.preconnect },
  ),
)

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { flushSync } = await import(web.resolve("react-dom"))
// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { toast } = await import("../../../../../../../../../../web/next/src/components/ui/toast")
const { Devices } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/devices")

beforeEach(() => {
  devices = [current]
  refuse = ""
  sent = []
  unreachable = ""
})

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  fetch.mockRestore()
  await GlobalRegistrator.unregister()
})

const withDevices = async (step: (host: HTMLElement) => Promise<void>) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client },
        createElement(Devices, { currentSessionId: current.id }),
      ),
    ),
  )
  await new Promise((resolve) => setTimeout(resolve, 50))
  try {
    await step(host)
  } finally {
    flushSync(() => root.unmount())
    client.clear()
    host.remove()
  }
}

const rows = (host: HTMLElement) =>
  [...host.querySelectorAll('[data-slot="item"]')].map((row) =>
    [...row.querySelectorAll("[data-slot]:not(:has([data-slot]))")].map((part) => part.textContent),
  )

test("this device leads with no time, and the others follow, the last used first", async () => {
  devices = [
    device(
      "old",
      5,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0",
    ),
    phone,
    current,
  ]
  await withDevices(async (host) => {
    expect(rows(host)).toEqual([
      ["Chrome on macOS", "This device"],
      ["Safari on iPhone", "2 days ago", "Log out"],
      ["Firefox on Windows", "5 days ago", "Log out"],
    ])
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
  devices = [device("current", 0, userAgent)]
  await withDevices(async (host) => {
    expect(rows(host)).toEqual([[name, "This device"]])
  })
})

test("one device alone has nothing to log out", async () => {
  await withDevices(async (host) => {
    expect(host.querySelectorAll("button")).toHaveLength(0)
  })
})

test.each([
  ["Log out Safari on iPhone", { body: { token: phone.token }, path: "revoke-session" }],
  ["Log out others", { body: {}, path: "revoke-other-sessions" }],
])("%s ends that session and drops its row", async (name, request) => {
  devices = [current, phone]
  await withDevices(async (host) => {
    const button = [...host.querySelectorAll("button")].find(
      (b) => (b.getAttribute("aria-label") ?? b.textContent) === name,
    )
    button!.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(sent).toEqual([request])
    expect(rows(host)).toEqual([["Chrome on macOS", "This device"]])
  })
})

test.each([
  ["is refused", "online"],
  ["has no connection", "offline"],
])("a log out that %s says so and can be pressed again", async (_, connection) => {
  devices = [current, phone]
  refuse = "revoke-session"
  const add = spyOn(toast, "add")
  await withDevices(async (host) => {
    window.dispatchEvent(new Event(connection))
    host.querySelector<HTMLElement>('[aria-label="Log out Safari on iPhone"]')!.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(rows(host)).toHaveLength(2)
    expect(host.querySelectorAll("[aria-disabled=true]")).toHaveLength(0)
    window.dispatchEvent(new Event("online"))
  })
  const toasts = add.mock.calls.map(([options]) => options)
  add.mockRestore()
  expect(toasts).toEqual([{ title: "Log out failed. Try again.", type: "error" }])
})

test("a reload that fails after a log out keeps the list and shows its cause", async () => {
  devices = [current, phone]
  await withDevices(async (host) => {
    refuse = "list-sessions"
    host.querySelector<HTMLElement>('[aria-label="Log out Safari on iPhone"]')!.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(rows(host)).toHaveLength(2)
    expect(host.textContent).toContain("Something went wrong. Try again.")
    expect(host.textContent).not.toContain("Can't load your devices.")
  })
})

test("with no connection, the first load and a reload both say so", async () => {
  devices = [current, phone]
  unreachable = "list-sessions"
  await withDevices(async (host) => {
    expect(rows(host)).toHaveLength(0)
    expect(host.textContent).toContain("Can't connect. Try again.")
  })
  unreachable = ""
  await withDevices(async (host) => {
    unreachable = "list-sessions"
    host.querySelector<HTMLElement>('[aria-label="Log out Safari on iPhone"]')!.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(rows(host)).toHaveLength(2)
    expect(host.textContent).toContain("Can't connect. Try again.")
  })
})

test("a list that fails to load comes back on Try again", async () => {
  refuse = "list-sessions"
  await withDevices(async (host) => {
    expect(host.textContent).toContain("Can't load your devices.")
    refuse = ""
    host.querySelector("button")!.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(rows(host)).toEqual([["Chrome on macOS", "This device"]])
  })
})
