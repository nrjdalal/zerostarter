import { expect, test } from "bun:test"

import { openDom, waitFor } from "../../../../../dom"

const { createElement, createRoot, flushSync } = await openDom()
const { useSearchAsYouType } =
  await import("../../../../../../web/next/src/components/docs/search-dialog")

const quiet = () => new Promise((resolve) => setTimeout(resolve, 50))

// WHY: each request waits until the test answers it, so the order of the answers is the test's own.
const mount = async (api: string) => {
  const asked: { answer: (status?: number) => void; at: number; query: string }[] = []
  globalThis.fetch = ((url: string) =>
    new Promise((resolve) => {
      const query = new URL(url, "http://localhost").searchParams.get("query")!
      const body = [{ id: query, content: query, type: "page", url: "/docs" }]
      asked.push({
        answer: (status = 200) => resolve(new Response(JSON.stringify(body), { status })),
        at: Date.now(),
        query,
      })
    })) as unknown as typeof fetch
  let search: any
  const Probe = () => {
    search = useSearchAsYouType(api)
    return null
  }
  const root = createRoot(document.createElement("div"))
  flushSync(() => root.render(createElement(Probe)))
  const type = (text: string) => flushSync(() => search.onSearchChange(text))
  return {
    ask: async (text: string) => {
      const before = asked.length
      type(text)
      await waitFor(() => asked.length > before)
    },
    asked,
    get: () => search,
    queries: () => asked.map((request) => request.query),
    root,
    type,
  }
}

test("each answer is shown though more was typed since, and an older one never replaces a newer", async () => {
  const { ask, asked, get, queries, root } = await mount("/order")
  await ask("a")
  await ask("au")
  await ask("aut")
  expect(queries()).toEqual(["a", "au", "aut"])
  asked[0]!.answer()
  await waitFor(() => get().data?.query === "a")
  expect(get().isLoading).toBe(true)
  asked[2]!.answer()
  await waitFor(() => get().data?.query === "aut")
  expect(get().isLoading).toBe(false)
  asked[1]!.answer()
  await quiet()
  expect(get().data?.query).toBe("aut")
  expect(get().data?.items[0].id).toBe("aut")
  root.unmount()
})

test("a fast typist sends the newest text alone, 100 ms after the request before it", async () => {
  const { ask, asked, queries, root, type } = await mount("/fast")
  await ask("a")
  type("au")
  type("aut")
  await ask("auth")
  expect(queries()).toEqual(["a", "auth"])
  expect(asked[1]!.at - asked[0]!.at).toBeGreaterThanOrEqual(99)
  root.unmount()
})

test("an emptied box shows nothing, and an answer still on its way stays away", async () => {
  const { ask, asked, get, root, type } = await mount("/empty")
  await ask("a")
  type("")
  asked[0]!.answer()
  await quiet()
  expect(get().data).toBeUndefined()
  expect(get().isLoading).toBe(false)
  root.unmount()
})

test("a failed answer shows only for the newest text, and its text asks again until it is answered", async () => {
  const { ask, asked, get, queries, root, type } = await mount("/error")
  await ask("a")
  // WHY: "au" still waits for its 100 ms when "a" fails
  type("au")
  asked[0]!.answer(500)
  await quiet()
  expect(get().error).toBeUndefined()
  await waitFor(() => asked.length === 2)
  asked[1]!.answer(500)
  await waitFor(() => get().error)
  await ask("aut")
  await ask("au")
  expect(queries()).toEqual(["a", "au", "aut", "au"])
  asked[3]!.answer()
  await waitFor(() => get().data?.query === "au")
  expect(get().error).toBeUndefined()

  // WHY: an answer that came once is kept, so the same text sends nothing
  await ask("auth")
  const before = get().data
  type("au")
  await waitFor(() => get().data !== before && !get().isLoading)
  expect(queries()).toEqual(["a", "au", "aut", "au", "auth"])
  root.unmount()
})
