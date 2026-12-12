import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import { Button } from "../../../../../../web/next/src/components/ui/button"

const root = join(import.meta.dir, "../../../../../..")
const web = createRequire(join(root, "web/next/package.json"))
const { createElement: h } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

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
    const files = new TextDecoder()
      .decode(Bun.spawnSync(["git", "-C", root, "ls-files", "web/next/src/*.tsx"]).stdout)
      .split("\n")
      .filter((file) => file && !file.startsWith("web/next/src/components/ui/"))
    const unfocusable: string[] = []
    for (const file of files) {
      const source = await Bun.file(join(root, file)).text()
      for (const name of ["AlertDialogAction", "Button"]) {
        for (const tag of openingTags(source, name)) {
          if (tag.includes("disabled={") && !tag.includes("focusableWhenDisabled")) {
            unfocusable.push(`${file}: ${tag.split("\n")[0]}`)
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
