import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { join } from "pathe"

const web = createRequire(join(import.meta.dir, "../../../../../../web/next/package.json"))

type Props = Record<string, unknown>

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const dialog = { ...(await import("../../../../../../web/next/src/components/ui/alert-dialog")) }

const part = ({ children }: Props) => createElement("div", null, children)

// WHY: the real parts live in a portal with an exit animation; plain elements that always render leave only ConfirmDialog's own logic.
mock.module("@/components/ui/alert-dialog", () => ({
  ...dialog,
  AlertDialog: part,
  AlertDialogAction: ({ children, variant }: Props) =>
    createElement("button", { "data-variant": variant }, children),
  AlertDialogCancel: part,
  AlertDialogContent: part,
  AlertDialogDescription: part,
  AlertDialogFooter: part,
  AlertDialogHeader: part,
  AlertDialogTitle: ({ children }: Props) => createElement("h2", null, children),
}))

const { ConfirmDialog } =
  await import("../../../../../../web/next/src/components/common/confirm-dialog")

let container: HTMLElement
let root: ReturnType<typeof createRoot>

const render = (props: Props) =>
  flushSync(() =>
    root.render(
      createElement(ConfirmDialog, { onConfirm: () => {}, onOpenChange: () => {}, ...props }),
    ),
  )

const shown = () => ({
  title: container.querySelector("h2")?.textContent,
  action: container.querySelector("button")?.textContent,
  variant: container.querySelector("button")?.getAttribute("data-variant"),
})

const ban = {
  title: "Ban a@x.com?",
  action: "Ban",
  description: "They cannot sign in.",
  variant: "destructive",
}
const unban = {
  title: "Unban 0 people?",
  action: "Unban",
  description: "They can sign in.",
  variant: "default",
}

beforeEach(() => {
  container = document.createElement("div")
  root = createRoot(container)
})

afterEach(() => flushSync(() => root.unmount()))

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

describe("ConfirmDialog", () => {
  test("holds its labels while it closes", () => {
    render({ ...ban, open: true })
    render({ ...unban, open: false })
    expect(shown()).toEqual({ title: "Ban a@x.com?", action: "Ban", variant: "destructive" })
    expect(container.textContent).toContain(ban.description)
  })

  test("follows new labels while open", () => {
    render({ ...ban, open: true })
    render({ ...unban, open: true })
    expect(shown()).toEqual({ title: "Unban 0 people?", action: "Unban", variant: "default" })
  })

  test("reopens with the new labels", () => {
    render({ ...ban, open: true })
    render({ ...ban, open: false })
    render({ ...unban, open: true })
    expect(shown()).toEqual({ title: "Unban 0 people?", action: "Unban", variant: "default" })
  })
})

describe("ConfirmDialog callers", () => {
  test("no table keeps its own copy of the dialog's labels", async () => {
    for (const dir of ["(access)/allowlist", "(access)/users", "waitlist"]) {
      const path = `../../../../../../web/next/src/app/(console)/console/${dir}/components/data-table.tsx`
      const source = await Bun.file(new URL(path, import.meta.url)).text()
      expect(source).not.toContain("useRef(pending")
    }
  })
})
