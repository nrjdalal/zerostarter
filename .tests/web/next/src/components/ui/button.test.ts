import { expect, test } from "bun:test"

import { join } from "pathe"

import { scan } from "../../../../../glob"

const src = join(import.meta.dir, "../../../../../../web/next/src")

const linkRenders = async () => {
  const hits: string[] = []
  for await (const rel of scan("**/*.tsx", src)) {
    if (rel.startsWith("components/ui/")) continue
    const text = await Bun.file(join(src, rel)).text()
    for (const render of text.matchAll(/render=\{\s*<(a|Link|ForesightLink)\b/g)) {
      const before = text.slice(0, render.index)
      const owner = [...before.matchAll(/^\s*<([A-Za-z.]+)\b/gm)].at(-1)?.[1]
      if (owner === "Button") hits.push(`${rel}:${before.split("\n").length}`)
    }
  }
  return hits
}

// WHY: components/ui is shadcn's, rewritten on every sync; its one such file, pagination.tsx, is imported nowhere. Base UI's Button sets role="button" on any element it renders but a native button, which overrides a link's own role; its docs and shadcn's both style the link with buttonVariants instead.
test("no Button renders a link, so no link carries role=button", async () => {
  expect(await linkRenders()).toEqual([])
})

test("no Button overrides its role back to link", async () => {
  const hits: string[] = []
  for await (const rel of scan("**/*.tsx", src)) {
    if (rel.startsWith("components/ui/")) continue
    const text = await Bun.file(join(src, rel)).text()
    if (text.includes('role="link"')) hits.push(rel)
  }
  expect(hits).toEqual([])
})
