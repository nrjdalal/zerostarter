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
  test("Navbar returns in the dashboard and the console before any session read", () => {
    const navbar = source.slice(
      source.indexOf("const inShell = "),
      source.indexOf("const SiteNavbar = () =>"),
    )
    expect(navbar).toContain('area === "(console)" || area === "(protected)"')
    expect(navbar).toContain("return inShell(useSelectedLayoutSegment()) ? null : <SiteNavbar />")
    expect(navbar).not.toContain("getSession")
  })

  test("GateNavbar shows the navbar only where Navbar steps aside, for a gate's error page", () => {
    const gate = source.slice(source.indexOf("export const GateNavbar = () =>"))
    expect(gate).toContain("return inShell(useSelectedLayoutSegment()) ? <SiteNavbar /> : null")
  })

  test("SiteNavbar reads the session past the cookie cache, so a session ended elsewhere shows Login", () => {
    const site = source.slice(source.indexOf("const SiteNavbar = () =>"))
    expect(site).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(site).not.toContain("useSession")
  })

  test("SiteNavbar reads the session through useQuery, with no effect of its own", () => {
    const read = source.slice(
      source.indexOf("const SiteNavbar = () =>"),
      source.indexOf("const [toDashboard"),
    )
    expect(read).toContain("const { data: session, isPending } = useQuery({")
    expect(read).toContain("if (error) throw new Error(error.message)")
    expect(read).not.toContain("useEffect")
  })

  test("SiteNavbar shows Login to a banned account, whose session a ban written by hand keeps", () => {
    const site = source.slice(source.indexOf("const SiteNavbar = () =>"))
    expect(site).toContain("session?.user && !isBanned(session.user) ?")
  })
})

describe("navbar buttons", () => {
  test("the mobile menu trigger takes the icon size instead of rebuilding it from sm", () => {
    const trigger = source.slice(source.indexOf("<SheetTrigger"), source.indexOf("</SheetTrigger>"))
    expect(trigger).toContain('size="icon"')
    expect(trigger).not.toContain("size-8")
    expect(trigger).not.toContain("[&_svg]")
  })

  test("the Dashboard and Get links are links styled by buttonVariants", () => {
    expect(source).toContain(
      'href="/dashboard"\n              className={cn(buttonVariants({ variant: "outline" })',
    )
    expect(source).toContain('className={cn(buttonVariants({ size: "sm" })')
    expect(source).not.toContain("<RiGithubFill className=")
  })
})
