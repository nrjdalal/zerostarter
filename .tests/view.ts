import { WEB } from "./stack"
import type { Client } from "./stack"

export const until = (condition: string) => `new Promise((resolve) => {
  const read = () => ((${condition}) ? resolve(true) : requestAnimationFrame(read))
  read()
})`

// WHY: a server-rendered button ignores a click until React hydrates it, which is when it gets its props key.
export const hydrated = (node: string) =>
  until(`Object.keys(${node} ?? {}).some((key) => key.startsWith("__reactProps"))`)

// WHY: React replaces `value` on the input itself and skips an event whose value it already set, so the prototype's setter types it.
export const send = (selector: string, text: string) => `(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(text)})
  input.dispatchEvent(new Event("input", { bubbles: true }))
  input.form.requestSubmit()
})()`

export const SHOWN = `document.body.innerText.match(/Can't open this|Can't load this page/)?.[0]`

// WHY: a page's own chunks are script tags in its HTML, so a script appended later is one it loads on demand.
export const LOSE_CHUNKS = `{
  const append = Node.prototype.appendChild
  window.failing = 0
  window.misses = {}
  Node.prototype.appendChild = function (node) {
    const { src } = node
    if (window.lost && src?.includes("/_next/static/chunks/")) {
      node.src = "/missing.js"
      window.failing++
      window.misses[src] ??= 0
      node.addEventListener("error", () => {
        window.failing--
        window.misses[src]++
      })
    }
    return append.call(this, node)
  }
}`

export const openView = async ({
  client,
  height = 900,
  width = 1440,
}: { client?: Client; height?: number; width?: number } = {}) => {
  // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
  const view = new Bun.WebView({ backend: { type: "chrome", url: false }, height, width })
  await view.navigate("about:blank")
  const cookies = [...(client?.cookies ?? [])].map(([name, value]) => ({ name, url: WEB, value }))
  if (cookies.length) await view.cdp("Network.setCookies", { cookies })
  return view
}
