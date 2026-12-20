import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { Button } from "../../../../../../web/next/src/components/ui/button"
import { scan } from "../../../../../glob"
import { fromRoot } from "../../../../../root"

const src = fromRoot("web/next/src")
const web = createRequire(join(src, "../package.json"))
const { createElement: h } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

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

type Pressable = { onClick: (event: { preventDefault: () => void }) => void }

const render = (props: Record<string, unknown>) => {
  let pressable: Pressable | undefined
  const html: string = renderToStaticMarkup(
    h(Button, {
      ...props,
      nativeButton: true,
      render: (rendered: Pressable) => {
        pressable = rendered
        return h("button", rendered)
      },
    }),
  )
  return { html, press: () => pressable?.onClick({ preventDefault: () => {} }) }
}

const openingTags = (source: string, name: string): string[] => {
  const tags: string[] = []
  for (let at = source.indexOf(`<${name}`); at !== -1; at = source.indexOf(`<${name}`, at + 1)) {
    if (/\w/.test(source[at + name.length + 1] ?? "")) continue
    let depth = 0
    let end = at
    while (end < source.length && !(source[end] === ">" && depth === 0)) {
      if (source[end] === "{") depth++
      if (source[end] === "}") depth--
      end++
    }
    tags.push(source.slice(at, end + 1))
  }
  return tags
}

describe("a button that disables itself while it fetches", () => {
  test("keeps focus while pending, since it is aria-disabled rather than disabled, and a second press reaches no handler", () => {
    let presses = 0
    const pending = render({
      disabled: true,
      focusableWhenDisabled: true,
      onClick: () => presses++,
    })
    expect(pending.html).toContain('aria-disabled="true"')
    expect(pending.html).not.toMatch(/\sdisabled=""/)
    pending.press()
    expect(presses).toBe(0)

    const idle = render({ disabled: false, focusableWhenDisabled: true, onClick: () => presses++ })
    idle.press()
    expect(presses).toBe(1)
  })

  test("every Button the app disables also stays focusable", async () => {
    const unfocusable: string[] = []
    for await (const rel of scan("**/*.tsx", src)) {
      if (rel.startsWith("components/ui/")) continue
      const source = await Bun.file(join(src, rel)).text()
      for (const name of ["AlertDialogAction", "Button"]) {
        for (const tag of openingTags(source, name)) {
          if (tag.includes("disabled={") && !tag.includes("focusableWhenDisabled")) {
            unfocusable.push(`${rel}: ${tag.split("\n")[0]}`)
          }
        }
      }
    }
    expect(unfocusable).toEqual([])
  })

  test("keeps the disabled look while aria-disabled", () => {
    const { html } = render({ disabled: true, focusableWhenDisabled: true })
    const classes = html.match(/class="([^"]*)"/)?.[1].split(" ") ?? []
    expect(classes).toContain("disabled:opacity-50")
    expect(classes).toContain("aria-disabled:opacity-50")
    expect(classes).toContain("aria-disabled:pointer-events-none")
  })
})
