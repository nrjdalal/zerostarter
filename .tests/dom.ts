import { afterAll } from "bun:test"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { web } from "./root"

type Answer = (url: string, init?: RequestInit) => Promise<Response>

// WHY: react-dom reads `window` and the auth client keeps `fetch` as they load, so a test opens the DOM, with its answer to `fetch`, before it imports a component.
export const openDom = async (answer?: Answer) => {
  process.env.SKIP_ENV_VALIDATION = "true"
  GlobalRegistrator.register({ url: "http://localhost:3000" })
  if (answer) {
    const fake = (url: string | URL | Request, init?: RequestInit) => answer(String(url), init)
    globalThis.fetch = Object.assign(fake, { preconnect: () => {} })
  }

  // WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run. The real `fetch` comes back with unregister.
  afterAll(async () => {
    await Bun.sleep(50)
    await GlobalRegistrator.unregister()
  })

  const { createElement } = await import(web.resolve("react"))
  const { flushSync } = await import(web.resolve("react-dom"))
  const { createRoot } = await import(web.resolve("react-dom/client"))

  // WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
  const typeInto = (input: Element, text: string) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, text)
    flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })))
  }

  return { createElement, createRoot, flushSync, typeInto }
}

export const submit = (form: Element | null) =>
  form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))

export const waitFor = async (found: () => unknown) => {
  while (!found()) await Bun.sleep(1)
}
