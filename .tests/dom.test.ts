import { afterAll, expect, test } from "bun:test"

import { openDom } from "./dom"

const real = globalThis.fetch

const { createElement, createRoot, flushSync, typeInto } = await openDom(async (url) =>
  Response.json(url),
)

// WHY: a file's hooks run in the order they register, so the page is already gone here.
afterAll(() => {
  expect(globalThis.fetch).toBe(real)
  expect(typeof document).toBe("undefined")
})

test("a test's own answer stands in for fetch while the page is open", async () => {
  expect(await (await fetch("http://api.test/")).json()).toBe("http://api.test/")
})

test.each(["input", "textarea"])("typing into an %s reaches React", (kind) => {
  const typed: string[] = []
  const host = document.createElement("div")
  const root = createRoot(host)
  const onChange = (event: { target: { value: string } }) => typed.push(event.target.value)
  flushSync(() => root.render(createElement(kind, { onChange, value: "" })))
  typeInto(host.firstElementChild!, "Jane")
  flushSync(() => root.unmount())
  expect(typed).toEqual(["Jane"])
})
