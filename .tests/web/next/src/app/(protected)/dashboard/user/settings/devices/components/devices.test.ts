import { beforeEach, expect, spyOn, test } from "bun:test"

import { openDom, waitFor } from "../../../../../../../../../../dom"
import { fromRoot, web } from "../../../../../../../../../../root"

const phone = { id: "phone", name: "Safari on iPhone", lastUsed: "2 days ago" }
const tablet = { id: "tablet", name: "Safari on iPad", lastUsed: "3 days ago" }
const old = { id: "old", name: "Firefox on Windows", lastUsed: "5 days ago" }
const OTHERS = [phone, tablet, old]

let ended = true
let offline = false
let refreshed = 0
let refuse: Record<string, number> = {}
let sent: { body?: unknown; path: string }[] = []

const { createElement, createRoot, flushSync } = await openDom(async (url, init) => {
  const path = new URL(url).pathname.split("/").pop()!
  if (path === "sessions" || path.startsWith("revoke-"))
    sent.push(init?.body ? { body: JSON.parse(String(init.body)), path } : { path })
  if (offline) throw new TypeError("Failed to fetch")
  if (path in refuse)
    return Response.json(
      { error: { code: "ERROR", message: "Not the page's words." }, message: "no" },
      { status: refuse[path] },
    )
  if (path === "sessions") return Response.json({ data: { ended } })
  return Response.json(path.startsWith("revoke-") ? { status: true } : null)
})

// WHY: the hook imports the ESM build, and the context lives per build, so the provider comes from the same one.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { toast } = await import("../../../../../../../../../../../web/next/src/components/ui/toast")
const { Devices } =
  await import("../../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/devices/components/devices")

beforeEach(() => {
  ended = true
  offline = false
  refreshed = 0
  refuse = {}
  sent = []
})

const withDevices = async (
  step: (host: HTMLElement) => Promise<void> | void,
  others: typeof OTHERS = OTHERS,
  more = false,
) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const client = new QueryClient()
  flushSync(() =>
    root.render(
      createElement(
        AppRouterContext.Provider,
        { value: { refresh: () => refreshed++ } },
        createElement(
          QueryClientProvider,
          { client },
          createElement(Devices, { current: "Chrome on macOS", more, others }),
        ),
      ),
    ),
  )
  try {
    await step(host)
  } finally {
    flushSync(() => root.unmount())
    client.clear()
    host.remove()
  }
}

const names = (host: HTMLElement) =>
  [...host.querySelectorAll('[role="listitem"] [data-slot="item-title"]')].map(
    (title) => title.textContent,
  )

const nameOf = (button: Element | null) =>
  button?.getAttribute("aria-label") ?? button?.textContent ?? ""

const press = (host: HTMLElement, name: string) => {
  const button = [...host.querySelectorAll("button")].find((one) => nameOf(one) === name)!
  button.focus()
  button.click()
}

test("the list is there at the first paint, this device first, and asks for nothing", async () => {
  await withDevices((host) => {
    expect(
      [...host.querySelectorAll('[role="listitem"]')].map((row) =>
        [...row.querySelectorAll("[data-slot]:not(:has([data-slot]))")].map(
          (part) => part.textContent,
        ),
      ),
    ).toEqual([
      ["Chrome on macOS", "This device"],
      ["Safari on iPhone", "2 days ago", "Log out"],
      ["Safari on iPad", "3 days ago", "Log out"],
      ["Firefox on Windows", "5 days ago", "Log out"],
    ])
    expect(sent).toEqual([])
  })
})

test("one device alone has nothing to log out", async () => {
  await withDevices((host) => {
    expect(host.querySelectorAll("button")).toHaveLength(0)
  }, [])
})

test("each Log out says which device it is and when that was last used", async () => {
  await withDevices((host) => {
    const buttons = [...host.querySelectorAll('[role="listitem"] button')]
    expect(
      buttons.map((button) => [
        nameOf(button),
        document.getElementById(button.getAttribute("aria-describedby")!)?.textContent,
      ]),
    ).toEqual(OTHERS.map(({ name, lastUsed }) => [`Log out ${name}`, lastUsed]))
  })
})

test("a log out names the session by its id, and the row leaves", async () => {
  await withDevices(async (host) => {
    press(host, "Log out Safari on iPad")
    await waitFor(() => names(host).length === 3)
    expect(names(host)).toEqual(["Chrome on macOS", "Safari on iPhone", "Firefox on Windows"])
    expect(sent).toEqual([{ body: { id: "tablet" }, path: "sessions" }])
    expect(refreshed).toBe(1)
  })
})

test("a session that was already gone is left to the page's next read, with no error", async () => {
  ended = false
  const add = spyOn(toast, "add")
  await withDevices(async (host) => {
    press(host, "Log out Safari on iPhone")
    await waitFor(() => refreshed)
    expect(names(host)).toHaveLength(4)
    expect(sent).toEqual([{ body: { id: "phone" }, path: "sessions" }])
  })
  const toasts = add.mock.calls.length
  add.mockRestore()
  expect(toasts).toBe(0)
})

test("a cut list says so in one line, until Log out others has ended them", async () => {
  const line = "Older devices are not shown. Log out others ends them too."
  await withDevices((host) => expect(host.textContent).not.toContain(line))
  await withDevices(
    async (host) => {
      expect(host.textContent).toContain(line)
      press(host, "Log out others")
      await waitFor(() => names(host).length === 1)
      expect(host.textContent).not.toContain(line)
    },
    OTHERS,
    true,
  )
})

test("Log out others leaves this device alone", async () => {
  await withDevices(async (host) => {
    press(host, "Log out others")
    await waitFor(() => names(host).length === 1)
    expect(names(host)).toEqual(["Chrome on macOS"])
    expect(sent).toEqual([{ body: {}, path: "revoke-other-sessions" }])
    expect(host.querySelectorAll("button")).toHaveLength(0)
  })
})

test.each([
  ["to the next Log out", OTHERS, "Log out Safari on iPhone", "Log out Safari on iPad"],
  [
    "from the last one to the one before",
    OTHERS,
    "Log out Firefox on Windows",
    "Log out Safari on iPad",
  ],
  ["to the list once none is left", [phone], "Log out Safari on iPhone", "Devices"],
  ["from Log out others to the list", OTHERS, "Log out others", "Devices"],
])("the focus goes %s", async (_, others, pressed, focused) => {
  await withDevices(async (host) => {
    const before = names(host).length
    press(host, pressed)
    await waitFor(() => names(host).length < before)
    expect(nameOf(document.activeElement)).toBe(focused)
  }, others)
})

test("the focus stays where the person has moved it meanwhile", async () => {
  await withDevices(async (host) => {
    press(host, "Log out Safari on iPhone")
    host.querySelector("a")!.focus()
    await waitFor(() => names(host).length === 3)
    expect(document.activeElement).toBe(host.querySelector("a"))
  })
})

test.each([
  [
    "the end is refused",
    "Log out Safari on iPhone",
    { sessions: 500 },
    "Log out failed. Try again.",
  ],
  [
    "all others are refused",
    "Log out others",
    { "revoke-other-sessions": 500 },
    "Log out failed. Try again.",
  ],
  [
    "this device was logged out",
    "Log out Safari on iPhone",
    { sessions: 401 },
    "Signed out. Sign in again.",
  ],
])(
  "when %s, no row leaves, the reason shows and it can be pressed again",
  async (_, pressed, refused, title) => {
    refuse = refused
    const add = spyOn(toast, "add")
    await withDevices(async (host) => {
      press(host, pressed)
      await waitFor(() => add.mock.calls.length && !host.querySelector("[aria-disabled=true]"))
      expect(names(host)).toHaveLength(4)
      expect(nameOf(document.activeElement)).toBe(pressed)
    })
    const toasts = add.mock.calls.map(([options]) => options)
    add.mockRestore()
    expect(toasts).toEqual([{ title, type: "error" }])
  },
)

test("with no connection a log out fails at once, with its reason", async () => {
  offline = true
  const add = spyOn(toast, "add")
  await withDevices(async (host) => {
    window.dispatchEvent(new Event("offline"))
    press(host, "Log out Safari on iPhone")
    await waitFor(() => add.mock.calls.length)
    window.dispatchEvent(new Event("online"))
    expect(names(host)).toHaveLength(4)
  })
  const toasts = add.mock.calls.map(([options]) => options)
  add.mockRestore()
  expect(toasts).toEqual([{ title: "Log out failed. Try again.", type: "error" }])
})
