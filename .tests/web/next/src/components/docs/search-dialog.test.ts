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
const { experimental_useSearch } = await import(web.resolve("fumadocs-core/search/client"))
const { useOneAtATime } =
  await import("../../../../../../web/next/src/components/docs/search-dialog")

afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const tick = () => wait(20)

const mount = async (wrap: (search: any) => any) => {
  const asked: { answer: () => void; query: string }[] = []
  const run = (query: string) =>
    new Promise((resolve) =>
      asked.push({
        answer: () => resolve([{ id: query, content: query, type: "page", url: "/docs" }]),
        query,
      }),
    )
  let search: any
  const Probe = () => {
    search = wrap(experimental_useSearch(run, { delayMs: 0 }))
    return null
  }
  const root = createRoot(document.createElement("div"))
  flushSync(() => root.render(createElement(Probe)))
  return {
    asked,
    get: () => search,
    root,
    type: async (text: string) => {
      search.onSearchChange(text)
      await tick()
    },
  }
}

test("an answer is shown though more was typed while it was on its way", async () => {
  const { asked, get, root, type } = await mount(useOneAtATime)
  await type("a")
  await type("au")
  await type("aut")
  asked[0]?.answer()
  await tick()
  expect(get().data?.query).toBe("a")
  expect(get().isLoading).toBe(true)
  await wait(100)
  expect(asked.map((request) => request.query)).toEqual(["a", "aut"])
  asked[1]?.answer()
  await tick()
  expect(get().data?.query).toBe("aut")
  expect(get().isLoading).toBe(false)
  root.unmount()
})

test("an emptied box shows nothing, and an answer still on its way stays away", async () => {
  const { asked, get, root, type } = await mount(useOneAtATime)
  await type("a")
  await type("")
  asked[0]?.answer()
  await tick()
  expect(get().data).toBeUndefined()
  expect(get().search).toBe("")
  root.unmount()
})

test("a fast typist on a fast line sends the first letter at once and then one request each 100 ms", async () => {
  const { asked, root, type } = await mount(useOneAtATime)
  await type("a")
  expect(asked.map((request) => request.query)).toEqual(["a"])
  asked[0]?.answer()
  await type("au")
  await type("aut")
  await type("auth")
  expect(asked.map((request) => request.query)).toEqual(["a"])
  await wait(100)
  expect(asked.map((request) => request.query)).toEqual(["a", "auth"])
  root.unmount()
})

test("today's hook alone drops that answer", async () => {
  const { asked, get, root, type } = await mount((search) => search)
  await type("a")
  await type("au")
  asked[0]?.answer()
  await tick()
  expect(get().data).toBeUndefined()
  root.unmount()
})

test("a request that never answers holds the next back for 2 s, not for good", async () => {
  const { asked, root, type } = await mount(useOneAtATime)
  await type("a")
  await type("au")
  expect(asked.map((request) => request.query)).toEqual(["a"])
  await wait(2100)
  expect(asked.map((request) => request.query)).toEqual(["a", "au"])
  root.unmount()
})
