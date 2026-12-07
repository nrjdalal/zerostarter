import { expect, test } from "bun:test"

function read(path: string) {
  return Bun.file(new URL(`../../../../../web/next/src/app/${path}`, import.meta.url)).text()
}

test("the head's theme script reads the same storage key, default and attribute as next-themes", async () => {
  const layout = await read("layout.tsx")
  const providers = await read("providers.tsx")
  const provider = providers.match(/<NextThemesProvider([^>]*)>/)?.[1] ?? ""
  expect(provider).toContain('attribute="class"')
  expect(provider).toContain('defaultTheme="system"')
  expect(provider).not.toContain("storageKey")
  expect(layout).toContain('localStorage.getItem("theme")||"system"')
  expect(layout).toContain("d.classList.add(t)")
})
