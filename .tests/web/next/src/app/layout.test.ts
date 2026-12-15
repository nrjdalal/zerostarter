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

  test("the root layout renders no main, so each page's own main is its one main landmark", () => {
    expect(layout).not.toContain("<main")
  })

  test("no file renders two mains, and no layout wraps Fumadocs' own main in another", async () => {
    const files = (await Array.fromAsync(scan("**/*.tsx", app))).filter(
      (file) => !file.startsWith("components/ui/"),
    )
    const sources = await Promise.all(files.map(async (file) => [file, await read(file)] as const))
    for (const [file, text] of sources) {
      const mains = text.match(/<main\b/g)?.length ?? 0
      expect(`${file} ${mains <= 1}`).toBe(`${file} true`)
      if (/<(Content|Docs)Layout\b/.test(text)) expect(`${file} ${mains}`).toBe(`${file} 0`)
    }
  })
})
