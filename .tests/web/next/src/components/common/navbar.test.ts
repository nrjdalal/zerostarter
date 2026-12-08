import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/navbar.tsx", import.meta.url),
).text()

const entry = (href: string) => source.split("\n").find((l) => l.includes(`href: "${href}"`)) ?? ""

describe("navbar links", () => {
  test("/docs, /blog and /hire predict their prefetch from the pointer", () => {
    for (const href of ["/docs", "/blog", "/hire"]) expect(entry(href)).toContain("predict: true")
  })

  test("both link lists render a predicted entry as a ForesightLink", () => {
    expect(source.match(/link\.predict \? ForesightLink : Link/g)?.length).toBe(2)
  })
})

describe("navbar session read", () => {
  // The dashboard's streamed shell hydrates before its gate restores the last active org, so a session read there caches a session with no org.
  test("Navbar returns in the dashboard and the console before any session read", () => {
    const navbar = source.slice(
      source.indexOf("export function Navbar()"),
      source.indexOf("function SiteNavbar()"),
    )
    expect(navbar).toContain('area === "(console)" || area === "(protected)"')
    expect(navbar).not.toContain("useSession")
    expect(source.slice(source.indexOf("function SiteNavbar()"))).toContain(
      "authClient.useSession()",
    )
  })
})
