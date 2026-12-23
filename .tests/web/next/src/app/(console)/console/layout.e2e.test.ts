import { describe, expect, test } from "bun:test"

import { routes } from "../../../../../../../web/next/src/lib/routes"
import {
  Client,
  directives,
  enabled,
  PRIVATE_DIRECTIVES,
  WEB,
  withAgent,
} from "../../../../../../stack"

// The console layout in web/next/src/app/(console)/console/layout.tsx on a running stack, which applies the gate: an anonymous visitor gets a 404 (never a redirect, so the console is never advertised), and the agent, an owner, gets the console home. A signed-in visitor below the rung gets the not-found page under a 200 with noindex, pinned in the users page's test.

describe.skipIf(!enabled)("web/next/src/app/(console)/console/layout.tsx", () => {
  test("the console does not exist for an anonymous visitor", async () => {
    const response = await new Client(WEB).fetch("/console")
    expect(response.status).toBe(404)
    expect(directives(response.headers.get("cache-control"))).toEqual(
      expect.arrayContaining(PRIVATE_DIRECTIVES),
    )
    const html = await response.text()
    expect(html).toContain("Page not found")
    expect(html).not.toContain("__next_error__")
  })

  test("another site's session cookie gets the not-found page with the navbar", async () => {
    const visitor = new Client(WEB)
    visitor.cookies.set("__Secure-canary.session_token", "made-up")
    const response = await visitor.fetch("/console")
    expect(response.status).toBe(404)
    const html = await response.text()
    expect(html).toContain("Page not found")
    expect(html).toContain('aria-label="Main navigation"')
  })

  test("a made-up session cookie of this site's own name gets the themed document with no shell, never the bare fallback", async () => {
    for (const name of ["__Secure-better-auth.session_token", "better-auth.session_token"]) {
      const visitor = new Client(WEB)
      visitor.cookies.set(name, "made-up")
      const response = await visitor.fetch("/console")
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).not.toContain("__next_error__")
      expect(html).not.toContain('data-slot="sidebar')
    }
  })

  test("the not-found page keeps the site's own title", async () => {
    const visitor = new Client(WEB)
    visitor.cookies.set("better-auth.session_token", "made-up")
    const titles = async (path: string) => {
      const html = await (await visitor.fetch(path)).text()
      return [...new Set(html.match(/<title>[^<]+<\/title>/g))]
    }
    const missing = await titles("/nothing-here")
    expect(missing).toHaveLength(1)
    const paths = routes.map(({ path }) => path).filter((path) => path.startsWith("/console"))
    expect(paths).toContain("/console")
    for (const path of [...paths, "/console/nothing-here"]) {
      expect(await titles(path), path).toEqual(missing)
    }
  })

  test("the owner gets the console home", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/console`)
      expect(response.status).toBe(200)
      expect(await response.text()).toContain("Console")
    })
  })
})
