import { describe, expect, spyOn, test } from "bun:test"

import { fromRoot, web } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

const source = await read("components/common/navbar.tsx")
const navbar = source.slice(source.indexOf("export const Navbar = ("))

describe("navbar links", () => {
  test("the desktop and the mobile menu both render NavLinks", () => {
    expect(navbar.match(/<NavLinks /g)?.length).toBe(2)
  })

  test("the menus link to the docs and the blog", () => {
    for (const href of ["/blog", "/docs"]) expect(source).toContain(`href: "${href}"`)
  })

  test("the menus link to the API docs, in a new tab", () => {
    expect(source).toContain('external: true, feature: "apiDocs", href: "/api/docs"')
    expect(source).toMatch(/if \(link\.external\) \{\s*return \(\s*<a\s[^>]*target="_blank"/)
  })

  test("the mobile menu opens from a button, and links to GitHub", () => {
    expect(navbar).toMatch(/<SheetTrigger\s+render=\{\s*<Button\s[^>]*aria-label="Open menu"/)
    expect(navbar).toContain("href={site.social.github}")
  })

  test("a signed-in user gets a link to the dashboard", () => {
    expect(navbar).toMatch(/<Link href="\/dashboard"[^>]*>\s*<DashboardLabel /)
  })

  test("the Dashboard link shows a spinner while its page loads", () => {
    expect(source).toMatch(/useLinkStatus\(\)\.pending \? <Spinner \/>/)
  })
})

describe("navbar session read", () => {
  test("a failed session read is thrown, and a session already read shows its label with no fade", async () => {
    process.env.SKIP_ENV_VALIDATION = "true"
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
    client.setQueryData(["navbar-session"], { user: { name: "Ada" } })
    const again = renderToString(createElement(AppRouterContext.Provider, { value: {} }, page))
    expect(again).toContain("Dashboard")
    expect(again).not.toContain("animate-in")
  })

  test("reads the session past the cookie cache, so a session ended elsewhere shows Login", () => {
    expect(navbar).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(navbar).not.toContain("useSession")
  })

  test("shows Login to a banned account, whose session a ban written by hand keeps", () => {
    expect(navbar).toContain("session?.user && !isBanned(session.user) ?")
  })
})
