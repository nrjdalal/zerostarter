import { beforeEach, expect, spyOn, test } from "bun:test"

import { openDom } from "../../../../../dom"

const { createElement, createRoot, flushSync } = await openDom(async () => Response.json(null))
const { SignedInPerson } = await import("../../../../../../web/next/src/lib/auth/open-tabs")

const reload = spyOn(window.location, "reload").mockImplementation(() => {})
const root = createRoot(document.createElement("div"))
const show = (id: string) => flushSync(() => root.render(createElement(SignedInPerson, { id })))

const other = new BroadcastChannel("signed-in-person")
const heard: unknown[] = []
other.onmessage = ({ data }) => heard.push(data)

beforeEach(async () => {
  show("cleo")
  show("ada")
  await Bun.sleep(20)
  document.body.hidden = false
  reload.mockClear()
  heard.length = 0
})

test.each([
  ["its own person", "does not load", "ada", 0],
  ["another person", "loads once", "ben", 1],
  ["nobody", "loads once", null, 1],
])("a tab that hears %s twice %s", async (_hears, _does, id, loads) => {
  other.postMessage(id)
  other.postMessage(id)
  await Bun.sleep(20)
  expect(reload).toHaveBeenCalledTimes(loads)
  expect(document.body.hidden).toBe(loads === 1)
})

test("a page with a new person tells the other tabs and loads again", async () => {
  show("ben")
  await Bun.sleep(20)
  expect(heard).toEqual(["ben"])
  expect(reload).toHaveBeenCalledTimes(1)
  expect(document.body.hidden).toBe(true)
})

test("a stopped load starts again", async () => {
  other.postMessage(null)
  await Bun.sleep(20)
  reload.mockClear()
  window.dispatchEvent(new Event("popstate"))
  expect(reload).toHaveBeenCalled()
  reload.mockClear()
  window.dispatchEvent(new Event("pageshow"))
  expect(reload).toHaveBeenCalled()
})
