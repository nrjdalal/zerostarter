import { describe, expect, test } from "bun:test"

import { scan } from "../../../../glob"

const app = new URL("../../../../../web/next/src/", import.meta.url).pathname
const read = (path: string) => Bun.file(`${app}${path}`).text()
const layout = await read("app/layout.tsx")

describe("web/next/src/app/layout.tsx", () => {
  test("tells the browser both color schemes before any script runs", () => {
    expect(layout).toMatch(/export const viewport: Viewport = \{\s*colorScheme: "light dark"/)
  })

  test("a skip link to #main is the body's first child, so it is the first tab stop on every page", () => {
    expect(layout).toMatch(/<body[^>]*>\s*<a\s[^>]*href="#main"/)
    expect(layout).toContain("fixed top-2 left-2 z-100 not-focus-visible:sr-only")
  })

  test("every page has one #main target and no layout nests a main inside Fumadocs' own", async () => {
    const files = (await Array.fromAsync(scan("**/*.tsx", app))).filter(
      (file) => !file.startsWith("components/ui/"),
    )
    const mains = await Promise.all(files.map(async (file) => [file, await read(file)] as const))
    for (const [file, text] of mains) {
      for (const main of text.match(/<main\b[^>]*>/g) ?? [])
        expect(`${file} ${main}`).toContain('id="main"')
      if (text.includes("<DocsLayout"))
        expect(`${file} ${text.includes("<main")}`).toBe(`${file} false`)
    }
    for (const content of ["(content)/docs", "(content)/blog"])
      expect(await read(`app/${content}/layout.tsx`)).toContain('id="main"')
  })
})
