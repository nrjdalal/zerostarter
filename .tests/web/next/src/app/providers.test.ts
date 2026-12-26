import { afterAll, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

process.env.SKIP_ENV_VALIDATION = "true"

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { createRoot } = await import(web.resolve("react-dom/client"))
// WHY: the hook imports the ESM build, and the context lives per build, so the reader comes from the same one.
const { useQuery } = await import(Bun.resolveSync("@tanstack/react-query", fromRoot("web/next")))
const { OuterProvider } = await import("../../../../../web/next/src/app/providers")
const { unwrap } = await import("../../../../../web/next/src/lib/api/client")

const page = createRoot(document.body.appendChild(document.createElement("div")))

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  page.unmount()
  await Bun.sleep(20)
  await GlobalRegistrator.unregister()
})

test("the query-state adapter wraps every page, so a table can read its state from the URL", async () => {
  const providers = await Bun.file(fromRoot("web/next/src/app/providers.tsx")).text()
  expect(providers).toContain("<NuqsAdapter>{children}</NuqsAdapter>")
})

const callsOf = async (name: string, send: () => Promise<unknown>) => {
  let calls = 0
  const { promise, resolve } = Promise.withResolvers<void>()
  const Reader = () => {
    const { isError } = useQuery({
      queryFn: () => {
        calls += 1
        return send()
      },
      queryKey: [name],
      retryDelay: 0,
    })
    if (isError) resolve()
    return null
  }
  page.render(createElement(OuterProvider, null, createElement(Reader, { key: name })))
  await promise
  return calls
}

const answer = (status: number, error?: Record<string, unknown>) => async () => {
  throw (await unwrap(Promise.resolve(Response.json({ error }, { status })))).error
}

test.each([
  ["a refusal", 1, answer(403, { code: "FORBIDDEN", message: "No.", status: 502 })],
  ["too many tries", 1, answer(429, { code: "TOO_MANY_REQUESTS", message: "Wait." })],
  ["a refused read of the sign-in client", 1, () => Promise.reject({ status: 401 })],
  ["a host's own 404 page", 1, answer(404)],
  ["a timeout", 4, answer(408)],
  ["a host's own 502 page", 4, answer(502)],
  ["an error with no status", 4, () => Promise.reject(new Error("old"))],
  ["a rejection with no error at all", 4, () => Promise.reject()],
  [
    "no network",
    4,
    async () => {
      throw (await unwrap(Promise.reject(new TypeError("Failed to fetch")))).error
    },
  ],
] as [string, number, () => Promise<unknown>][])("%s: a read is sent %i times", async (...row) => {
  const [name, calls, send] = row
  expect(await callsOf(name, send)).toBe(calls)
})
