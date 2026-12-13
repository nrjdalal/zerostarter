import { describe, expect, test } from "bun:test"

const WEB = new URL("../../../../../../web/next/src/", import.meta.url)
const read = (path: string) => Bun.file(new URL(path, WEB)).text()

const source = await read("components/common/navbar.tsx")
const navbar = source.slice(source.indexOf("export const Navbar = ("))

const entry = (href: string) => source.split("\n").find((l) => l.includes(`href: "${href}"`)) ?? ""

describe("navbar links", () => {
  test("/docs, /blog and /hire predict their prefetch from the pointer", () => {
    for (const href of ["/docs", "/blog", "/hire"]) expect(entry(href)).toContain("predict: true")
  })

  test("the desktop and mobile menus render one NavLinks list", () => {
    expect(source.match(/link\.predict \? ForesightLink : Link/g)?.length).toBe(1)
    expect(navbar.match(/<NavLinks /g)?.length).toBe(2)
  })

  test("a link that opens a new tab trails the app's one external mark", () => {
    expect(source).toContain("<RiExternalLinkLine ")
    expect(source).not.toContain("RiArrowRightUpLine")
  })
})

describe("navbar placement", () => {
  test("reads no URL hook, so the docs and blog shells prerender it without one", () => {
    for (const hook of ["usePathname", "useSelectedLayoutSegment", "useParams"])
      expect(source).not.toContain(hook)
    expect(navbar).toContain("export const Navbar = ({ active }: { active?: string })")
  })

  test("the root layout renders none; each area outside the two shells renders its own", async () => {
    expect(await read("app/layout.tsx")).not.toContain("Navbar")
    for (const [path, tag] of [
      ["app/(content)/blog/layout.tsx", '<Navbar active="/blog" />'],
      ["app/(content)/docs/layout.tsx", '<Navbar active="/docs" />'],
      ["app/(marketing)/hire/page.tsx", '<Navbar active="/hire" />'],
      ["app/(marketing)/page.tsx", "<Navbar />"],
      ["app/(marketing)/resume/page.tsx", "<Navbar />"],
      ["app/error.tsx", "<Navbar />"],
      ["app/not-found.tsx", "<Navbar />"],
      ["app/waitlist/layout.tsx", "<Navbar />"],
    ])
      expect(await read(path)).toContain(tag)
    for (const shell of ["app/(console)/console/layout.tsx", "app/(protected)/layout.tsx"])
      expect(await read(shell)).not.toContain("Navbar")
  })

  test("the Dashboard button shows its spinner from the link's own status, with no effect", () => {
    expect(source).toContain("useLinkStatus()")
    expect(source).not.toContain("useEffect")
    expect(source).not.toContain("toDashboard")
  })
})

describe("navbar session read", () => {
  test("reads the session past the cookie cache, so a session ended elsewhere shows Login", () => {
    expect(navbar).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(navbar).not.toContain("useSession")
  })

  test("reads the session through useQuery", () => {
    expect(navbar).toContain("const { data: session, isPending } = useQuery({")
    expect(navbar).toContain("if (error) throw new Error(error.message)")
  })

  test("shows Login to a banned account, whose session a ban written by hand keeps", () => {
    expect(navbar).toContain("session?.user && !isBanned(session.user) ?")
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
  })
})
