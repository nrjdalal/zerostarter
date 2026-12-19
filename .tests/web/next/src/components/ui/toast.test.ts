import { expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import {
  Toast,
  ToastClose,
  ToastProvider,
  ToastViewport,
} from "../../../../../../web/next/src/components/ui/toast"

const web = createRequire(join(import.meta.dir, "../../../../../../web/next/package.json"))
const { createElement: h } = await import(web.resolve("react"))
const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))

test("a collapsed toast's close button reaches a screen reader, and only its icon is hidden", () => {
  const toast = { id: "t", title: "Saved" }
  const html: string = renderToStaticMarkup(
    h(ToastProvider, null, h(ToastViewport, null, h(Toast, { toast }, h(ToastClose)))),
  )
  const button = html.match(/<button[^>]*data-slot="toast-close"[^>]*>/)?.[0] ?? ""
  expect(button).toContain('aria-label="Close toast"')
  expect(button).not.toContain("aria-hidden")
  expect(html.match(/<svg[^>]*>/)?.[0]).toContain('aria-hidden="true"')
})
