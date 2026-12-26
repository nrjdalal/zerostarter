import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { fromRoot } from "../../../../root"

const app = fromRoot("web/next/src")
const read = (path: string) => Bun.file(join(app, path)).text()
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
})
