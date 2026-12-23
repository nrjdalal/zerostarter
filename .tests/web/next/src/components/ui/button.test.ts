import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { Button } from "../../../../../../web/next/src/components/ui/button"
import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))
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

  test("keeps the disabled look while aria-disabled", () => {
    const { html } = render({ disabled: true, focusableWhenDisabled: true })
    const classes = html.match(/class="([^"]*)"/)?.[1].split(" ") ?? []
    expect(classes).toContain("disabled:opacity-50")
    expect(classes).toContain("aria-disabled:opacity-50")
    expect(classes).toContain("aria-disabled:pointer-events-none")
  })
})
