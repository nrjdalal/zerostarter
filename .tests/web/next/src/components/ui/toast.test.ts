import { expect, test } from "bun:test"
import { createRequire } from "node:module"

import { join } from "pathe"

import {
  Toast,
  ToastClose,
  ToastContent,
  ToastProvider,
  ToastStatic,
  ToastTitle,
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

const tag = (html: string, slot: string) =>
  html.match(new RegExp(`<[a-z0-9]+[^>]*data-slot="${slot}"[^>]*>`))?.[0] ?? ""

const attr = (el: string, name: string) => el.match(new RegExp(` ${name}="([^"]*)"`))?.[1]

test("ToastStatic renders on the server with the Toaster's own classes and close button", () => {
  const toast = { id: "t", title: "Saved" }
  const live: string = renderToStaticMarkup(
    h(
      ToastProvider,
      null,
      h(
        ToastViewport,
        null,
        h(Toast, { toast }, h(ToastContent, null, h(ToastTitle), h(ToastClose))),
      ),
    ),
  )
  const still: string = renderToStaticMarkup(
    h(ToastStatic, { title: "Sign-in failed.", onClose: () => {}, type: "error" }),
  )
  expect(attr(tag(still, "toast-static"), "class")).toBe(attr(tag(live, "toast-viewport"), "class"))
  for (const slot of ["toast-content", "toast-title", "toast-close"])
    expect(attr(tag(still, slot), "class")).toBe(attr(tag(live, slot), "class"))
  expect(attr(tag(still, "toast"), "class")).toStartWith(`${attr(tag(live, "toast"), "class")} `)
  expect(attr(tag(still, "toast"), "class")).toEndWith(
    "[body:has([data-slot=toast-viewport]_[data-slot=toast])_&amp;]:[transform:translateY(calc(-1*var(--gap)-10%))_scale(0.9)]",
  )
  expect(attr(tag(still, "toast"), "role")).toBe("alert")
  expect(still).toContain("Sign-in failed.")
  const close = tag(still, "toast-close")
  expect(attr(close, "aria-label")).toBe(attr(tag(live, "toast-close"), "aria-label"))
  expect(close).not.toContain("aria-hidden")
  expect(attr(tag(still, "toast-icon"), "class")).toBeDefined()
  expect(still.match(/<svg[^>]*>/g)).toHaveLength(2)
  for (const svg of still.match(/<svg[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"')
})
