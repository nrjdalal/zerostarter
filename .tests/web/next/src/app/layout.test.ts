import { describe, expect, test } from "bun:test"

import { scan } from "../../../../glob"

const app = new URL("../../../../../web/next/src/", import.meta.url).pathname
const read = (path: string) => Bun.file(`${app}${path}`).text()
const layout = await read("app/layout.tsx")

describe("web/next/src/app/layout.tsx", () => {
  test("the head's theme script reads the same storage key, default and attribute as next-themes", async () => {
    const providers = await read("app/providers.tsx")
    const provider = providers.match(/<NextThemesProvider([^>]*)>/)?.[1] ?? ""
    expect(provider).toContain('attribute="class"')
    expect(provider).toContain('defaultTheme="system"')
    expect(provider).not.toContain("storageKey")
    expect(layout).toContain('localStorage.getItem("theme")||"system"')
    expect(layout).toContain("d.classList.add(t)")
  })

  test("tells the browser both color schemes before any script runs", () => {
    expect(layout).toMatch(/export const viewport: Viewport = \{\s*colorScheme: "light dark"/)
  })

  test("a skip link to #main is the body's first child, so it is the first tab stop on every page", () => {
    expect(layout).toMatch(/<body[^>]*>\s*<a\s[^>]*href="#main"/)
  })

  test("the focused skip link sits below the fixed header, in line with the navbar's left padding", async () => {
    const navbar = await read("components/common/navbar.tsx")
    expect(navbar).toContain(
      '<header className="fixed top-0 left-0 z-50 w-full border-b bg-background">',
    )
    expect(navbar).toContain(
      '<div className="flex min-h-14 items-center justify-between pr-5 pl-3.5">',
    )
    expect(layout).toContain("fixed top-16 left-3.5 z-100 not-focus-visible:sr-only")
  })

  test("every page has one #main target and no layout nests a main inside Fumadocs' own", async () => {
    const files = (await Array.fromAsync(scan("**/*.tsx", app))).filter(
      (file) => !file.startsWith("components/ui/"),
    )
    const sources = await Promise.all(files.map(async (file) => [file, await read(file)] as const))
    for (const [file, text] of sources) {
      for (const main of text.match(/<main\b[^>]*>/g) ?? [])
        expect(`${file} ${main}`).toContain('id="main"')
      if (text.includes("<DocsLayout"))
        expect(`${file} ${text.includes("<main")}`).toBe(`${file} false`)
    }
    for (const content of ["(content)/docs", "(content)/blog"])
      expect(await read(`app/${content}/layout.tsx`)).toContain('id="main"')
  })
})
