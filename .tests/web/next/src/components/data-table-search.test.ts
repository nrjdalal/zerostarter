import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

// WHY: the table imports the ESM builds, and the context lives per build, so the providers come from the same ones.
const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { NuqsTestingAdapter } = await import(
  Bun.resolveSync("nuqs/adapters/testing", fromRoot("web/next"))
)
const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { useDataTable } = await import("../../../../../web/next/src/components/data-table")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Row = { id: string }

const mount = (searchParams: string) => {
  const asked: string[] = []
  const fetchPage = async ({ page, search }: { page: number; search: string }) => {
    asked.push(search)
    return { hasNextPage: false, page, rows: [] as Row[], total: 0 }
  }
  let data!: ReturnType<typeof useDataTable<Row>>
  const Rows = () => {
    data = useDataTable<Row>({ columns: [], fetchPage, queryKey: "rows" })
    return null
  }
  const root = createRoot(document.createElement("div"))
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(NuqsTestingAdapter, { hasMemory: true, searchParams }, createElement(Rows)),
      ),
    ),
  )
  const type = async (value: string) => {
    flushSync(() => data.table.setGlobalFilter(value))
    await sleep(20)
  }
  return { asked, root, type }
}

test("typing asks the server once, after the last letter, and an emptied box at once", async () => {
  const { asked, root, type } = mount("")
  await sleep(50)
  for (const value of ["a", "an", "ann"]) await type(value)
  expect(asked).toEqual([""])
  await sleep(400)
  expect(asked).toEqual(["", "ann"])

  await type("")
  expect(asked).toEqual(["", "ann", ""])

  await type("b")
  expect(asked).toEqual(["", "ann", ""])
  await sleep(400)
  expect(asked).toEqual(["", "ann", "", "b"])
  flushSync(() => root.unmount())
})

test("a search already in the address is asked for at once", async () => {
  const { asked, root } = mount("?q=ann")
  await sleep(50)
  expect(asked).toEqual(["ann"])
  flushSync(() => root.unmount())
})
