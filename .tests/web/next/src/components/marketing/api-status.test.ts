import { afterAll, afterEach, beforeEach, describe, expect, jest, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { ApiStatus, healthQuery } =
  await import("../../../../../../web/next/src/components/marketing/api-status")

const realFetch = globalThis.fetch
const RealWebSocket = globalThis.WebSocket

const answer = (status: number, body: unknown) => {
  globalThis.fetch = (async () => Response.json(body, { status })) as unknown as typeof fetch
}

afterEach(() => {
  globalThis.fetch = realFetch
})

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

describe("healthQuery", () => {
  test("one queryOptions keys the REST health poll, so a reader and an invalidation share it", () => {
    expect([...healthQuery.queryKey]).toEqual(["api-health"])
    expect(healthQuery.refetchInterval).toBe(30000)
  })

  test("resolves to the health payload when the API answers ok", async () => {
    answer(200, { data: { message: "ok" } })
    const data = await new QueryClient().fetchQuery(healthQuery)
    expect(data).toEqual({ message: "ok" })
  })

  test("rejects with the API's message when it answers an error", async () => {
    answer(503, { error: { code: "INTERNAL_SERVER_ERROR", message: "down" } })
    await expect(new QueryClient().fetchQuery({ ...healthQuery, retry: false })).rejects.toThrow(
      "down",
    )
  })
})

describe("the socket and the tab", () => {
  const LONGER_THAN_EVERY_TIMER_MS = 60_000
  let sockets: FakeSocket[] = []
  let container: HTMLElement
  let root: ReturnType<typeof createRoot>

  class FakeSocket extends EventTarget {
    open = true

    constructor() {
      super()
      sockets.push(this)
    }

    // WHY: a browser sends the close event after close() returns, so an old socket's event can meet a newer socket
    close() {
      if (!this.open) return
      this.open = false
      setTimeout(() => this.dispatchEvent(new Event("close")))
    }

    drop() {
      this.open = false
      this.dispatchEvent(new Event("close"))
    }

    frame() {
      this.dispatchEvent(new MessageEvent("message", { data: '{"message":"ok"}' }))
    }
  }

  const tab = (visibilityState: DocumentVisibilityState) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: visibilityState,
    })
    document.dispatchEvent(new Event("visibilitychange"))
  }

  const mount = () =>
    flushSync(() =>
      root.render(
        createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ApiStatus)),
      ),
    )

  const open = () => sockets.map((socket) => socket.open)

  beforeEach(() => {
    jest.useFakeTimers()
    answer(200, { data: { message: "ok" } })
    globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket
    sockets = []
    tab("visible")
    container = document.createElement("div")
    root = createRoot(container)
  })

  afterEach(() => {
    flushSync(() => root.unmount())
    jest.useRealTimers()
    globalThis.WebSocket = RealWebSocket
  })

  test("a hidden tab closes its socket and opens none, and one opens on its return", () => {
    mount()
    sockets[0]!.frame()
    expect(open()).toEqual([true])
    tab("hidden")
    expect(open()).toEqual([false])
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([false])
    tab("visible")
    expect(open()).toEqual([false, true])
  })

  test("quick hide-and-show switches leave one open socket", () => {
    mount()
    for (const state of ["hidden", "visible", "hidden", "visible"] as const) tab(state)
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([false, false, true])
  })

  test("a hidden tab drops the live pulse", () => {
    const pulse = () => container.innerHTML.includes("animate-pulse")
    mount()
    flushSync(() => sockets[0]!.frame())
    expect(pulse()).toBe(true)
    flushSync(() => tab("hidden"))
    expect(pulse()).toBe(false)
  })

  test("a tab that hides while it waits to connect again stays without a socket", () => {
    mount()
    sockets[0]!.drop()
    tab("hidden")
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([false])
    tab("visible")
    expect(open()).toEqual([false, true])
  })

  test("a tab that opens hidden opens no socket until it is shown", () => {
    tab("hidden")
    mount()
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([])
    tab("visible")
    expect(open()).toEqual([true])
  })

  test("a visible tab still connects again after a drop and after silence", () => {
    mount()
    sockets[0]!.drop()
    jest.advanceTimersByTime(3000)
    expect(open()).toEqual([false, true])
    sockets[1]!.frame()
    jest.advanceTimersByTime(12_000)
    expect(open()).toEqual([false, false])
    jest.advanceTimersByTime(3000)
    expect(open()).toEqual([false, false, true])
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([false, false, true])
  })

  test("a page left behind closes its socket and opens none", () => {
    mount()
    sockets[0]!.frame()
    flushSync(() => root.unmount())
    jest.advanceTimersByTime(LONGER_THAN_EVERY_TIMER_MS)
    expect(open()).toEqual([false])
  })
})
