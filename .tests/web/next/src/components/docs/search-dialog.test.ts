import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { useSearchAsYouType } =
  await import("../../../../../../web/next/src/components/docs/search-dialog")

const { fetch } = globalThis
afterAll(async () => {
  globalThis.fetch = fetch
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const tick = () => wait(20)

// WHY: each request waits until the test answers it, so the order of the answers is the test's own.
const mount = async (api: string) => {
  const asked: { answer: (status?: number) => Promise<unknown>; query: string }[] = []
  globalThis.fetch = ((url: string) =>
    new Promise((resolve) => {
      const query = new URL(url, "http://localhost").searchParams.get("query")!
      asked.push({
        answer: (status = 200) => {
          const body = [{ id: query, content: query, type: "page", url: "/docs" }]
          resolve(new Response(JSON.stringify(body), { status }))
          return tick()
        },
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
  return {
    asked,
    get: () => search,
    queries: () => asked.map((request) => request.query),
    root,
    type: async (text: string, ms = 120) => {
      search.onSearchChange(text)
      await wait(ms)
    },
  }
}

test("each answer is shown though more was typed since, and an older one never replaces a newer", async () => {
  const { asked, get, queries, root, type } = await mount("/order")
  await type("a")
  await type("au")
  await type("aut")
  expect(queries()).toEqual(["a", "au", "aut"])
  await asked[0]!.answer()
  expect(get().data?.query).toBe("a")
  expect(get().isLoading).toBe(true)
  await asked[2]!.answer()
  expect(get().data?.query).toBe("aut")
  expect(get().isLoading).toBe(false)
  await asked[1]!.answer()
  expect(get().data?.query).toBe("aut")
  root.unmount()
})

test("a fast typist sends the first letter at once and then one request each 100 ms", async () => {
  const { queries, root, type } = await mount("/fast")
  await type("a", 20)
  expect(queries()).toEqual(["a"])
  await type("au", 20)
  await type("aut", 20)
  await type("auth", 20)
  expect(queries()).toEqual(["a"])
  await wait(100)
  expect(queries()).toEqual(["a", "auth"])
  root.unmount()
})

test("an emptied box shows nothing, and an answer still on its way stays away", async () => {
  const { asked, get, root, type } = await mount("/empty")
  await type("a")
  await type("")
  await asked[0]!.answer()
  expect(get().data).toBeUndefined()
  expect(get().isLoading).toBe(false)
  root.unmount()
})

test("a failed answer shows only for the newest text, and the same text asks again later", async () => {
  const { asked, get, queries, root, type } = await mount("/error")
  await type("a")
  await type("au")
  await asked[0]!.answer(500)
  expect(get().error).toBeUndefined()
  await asked[1]!.answer(500)
  expect(get().error).toBeInstanceOf(Error)
  await type("aut")
  await type("au")
  expect(queries()).toEqual(["a", "au", "aut", "au"])
  await asked[3]!.answer()
  expect(get().error).toBeUndefined()
  expect(get().data?.query).toBe("au")
  root.unmount()
})
