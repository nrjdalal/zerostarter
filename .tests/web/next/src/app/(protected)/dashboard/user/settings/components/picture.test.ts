import { expect, mock, spyOn, test } from "bun:test"

import { openDom } from "../../../../../../../../../dom"
import { fromRoot, web } from "../../../../../../../../../root"

let status = 200
let held = Promise.resolve()
const sent: string[] = []

const { createElement, createRoot, flushSync } = await openDom(async (url, init) => {
  const { pathname } = new URL(url)
  if (pathname.endsWith("/get-session")) return Response.json(null)
  sent.push(`${init?.method} ${pathname}`)
  await held
  if (!status) throw new TypeError("Failed to fetch")
  if (status === 200) return Response.json({ data: { id: "new" } })
  const code = status === 429 ? "TOO_MANY_REQUESTS" : "INTERNAL_SERVER_ERROR"
  return Response.json({ error: { code, message: "The API's own words." } }, { status })
})

// WHY: happy-dom reads no picture, so these two stand in for the browser's own reader and canvas; the settings page's e2e test runs the real ones.
Object.assign(globalThis, {
  createImageBitmap: async (file: File) => {
    if (file.name === "broken") throw new DOMException("The source image could not be decoded.")
    return { height: 3000, width: 4000 }
  },
  OffscreenCanvas: class {
    convertToBlob = async () => new Blob(["small"])
    getContext = () => ({ drawImage: () => {} })
  },
})

const { QueryClient, QueryClientProvider } = await import(
  Bun.resolveSync("@tanstack/react-query", fromRoot("web/next"))
)
const { AppRouterContext } = await import(
  web.resolve("next/dist/shared/lib/app-router-context.shared-runtime")
)
const { toast } = await import("../../../../../../../../../../web/next/src/components/ui/toast")
const { Picture } =
  await import("../../../../../../../../../../web/next/src/app/(protected)/dashboard/user/settings/components/picture")

const OWN = "/api/v1/files/old"
const GOOGLE = "https://lh3.googleusercontent.com/a/x"
const SEND = ["POST /api/v1/files"]

const mount = (image: string | null, refresh = () => {}) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(
          AppRouterContext.Provider,
          { value: { refresh } },
          createElement(Picture, { image }),
        ),
      ),
    ),
  )
  const remove = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Remove")
  return {
    end: () => {
      flushSync(() => root.unmount())
      host.remove()
    },
    host,
    pick: (name: string) => {
      const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
      Object.defineProperty(input, "files", { value: [new File(["photo"], name)] })
      input.dispatchEvent(new Event("change", { bubbles: true }))
    },
    remove,
  }
}

const settle = () => Bun.sleep(50)

test.each([
  ["a picture is sent and said", null, "me.jpg", 200, SEND, "Picture updated"],
  [
    "a file the browser cannot read is never sent",
    null,
    "broken",
    200,
    [],
    "Can't read this picture.",
  ],
  ["too many tries are said", OWN, "me.jpg", 429, SEND, "Too many tries. Try again later."],
  ["no connection is said", OWN, "me.jpg", 0, SEND, "Can't connect. Try again."],
  [
    "any other refusal is said in the API's words",
    OWN,
    "me.jpg",
    500,
    SEND,
    "The API's own words.",
  ],
  ["an uploaded picture is deleted", OWN, "", 200, [`DELETE ${OWN}`], "Picture removed"],
  [
    "a Google picture is taken off the user",
    GOOGLE,
    "",
    200,
    ["POST /api/auth/update-user"],
    "Picture removed",
  ],
  [
    "a Google picture that stays is said",
    GOOGLE,
    "",
    500,
    ["POST /api/auth/update-user"],
    "Picture not removed. Try again.",
  ],
  ["a failed removal is said", OWN, "", 500, [`DELETE ${OWN}`], "The API's own words."],
])("%s", async (_, image, picked, answer, requests, said) => {
  status = answer
  sent.length = 0
  const add = spyOn(toast, "add")
  const refresh = mock(() => {})
  const { end, host, pick, remove } = mount(image, refresh)
  const offersRemove = remove() !== undefined
  if (picked) pick(picked)
  else remove()!.click()
  await settle()
  const stillOffersRemove = remove() !== undefined
  const alert = host.querySelector('[role="alert"]')?.textContent ?? ""
  const toasts = add.mock.calls.map(([options]) => String(options.title))
  const refreshes = refresh.mock.calls.length
  end()
  add.mockRestore()
  expect({ offersRemove, sent }).toEqual({ offersRemove: image !== null, sent: requests })
  if (alert) expect(stillOffersRemove).toBe(offersRemove)
  expect({ alert, refreshes, toasts }).toEqual(
    /^Picture (updated|removed)$/.test(said)
      ? { alert: "", refreshes: 1, toasts: [said] }
      : { alert: said, refreshes: 0, toasts: [] },
  )
})

test("the picked photo shows while it is sent, and goes again when it cannot be saved", async () => {
  status = 500
  const send = Promise.withResolvers<void>()
  held = send.promise
  const { end, host, pick } = mount(null)
  const label = () => host.querySelector("button")?.textContent
  pick("me.jpg")
  await settle()
  const sending = label()
  send.resolve()
  await settle()
  const failed = label()
  end()
  expect({ failed, sending }).toEqual({ failed: "Add picture", sending: "Change picture" })
})

test("Remove right after an upload deletes the new picture, before the page has read its address, and keeps the focus", async () => {
  status = 200
  sent.length = 0
  const { end, pick, remove } = mount(null)
  pick("me.jpg")
  await settle()
  remove()!.click()
  await settle()
  const focused = document.activeElement?.textContent
  end()
  expect(focused).toBe("Add picture")
  expect(sent).toEqual([...SEND, "DELETE /api/v1/files/new"])
})
