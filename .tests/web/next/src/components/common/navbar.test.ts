import { describe, expect, spyOn, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

const source = await read("components/common/navbar.tsx")
const navbar = source.slice(source.indexOf("export const Navbar = ("))

describe("navbar links", () => {
  test("the desktop and the mobile menu both render NavLinks", () => {
    expect(navbar.match(/<NavLinks /g)?.length).toBe(2)
  })
})

describe("navbar session read", () => {
  test("a failed session read is thrown, so it never passes for a signed-out visitor", async () => {
    process.env.SKIP_ENV_VALIDATION = "true"
    const web = createRequire(fromRoot("web/next/package.json"))
    // WHY: the auth client keeps the `fetch` it finds as it loads, so the fake one stands in before the navbar's import.
    using _fetch = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(async () => Response.json({ message: "down" }, { status: 503 }), {
        preconnect: globalThis.fetch.preconnect,
      }),
    )
    const { createElement } = await import(web.resolve("react"))
    const { renderToString } = await import(web.resolve("react-dom/server"))
    const { AppRouterContext } = await import(
      web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
    )
    const { QueryClient, QueryClientProvider } = await import(
      Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
    )
    const { Navbar } = await import("../../../../../../web/next/src/components/common/navbar")
    const client = new QueryClient()
    const page = createElement(QueryClientProvider, { client }, createElement(Navbar))
    renderToString(createElement(AppRouterContext.Provider, { value: {} }, page))
    const query = client.getQueryCache().find({ queryKey: ["navbar-session"] })
    await expect(query.options.queryFn()).rejects.toThrow("down")
  })

  test("reads the session past the cookie cache, so a session ended elsewhere shows Login", () => {
    expect(navbar).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(navbar).not.toContain("useSession")
  })

  test("shows Login to a banned account, whose session a ban written by hand keeps", () => {
    expect(navbar).toContain("session?.user && !isBanned(session.user) ?")
  })
})
