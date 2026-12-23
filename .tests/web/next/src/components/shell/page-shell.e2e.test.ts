import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../packages/config/src/site"
import { routes } from "../../../../../../web/next/src/lib/routes"
import { enabled, WEB, withAgent } from "../../../../../stack"

type Box = { left: number; top: number; width: number }

// WHY: a streamed page holds its content hidden until it is revealed, so the box is read once it has a width.
const HEADER_BOX = `new Promise((resolve) => {
  const read = () => {
    const box = document.querySelector('[data-slot="page-header"]')?.getBoundingClientRect()
    if (box?.width) resolve({ left: box.left, top: box.top, width: box.width })
    else requestAnimationFrame(read)
  }
  read()
})`

// WHY: the docs are laid out by their own columns, with no page header.
const paths = routes
  .filter(({ feature, path }) => path !== "/console/docs" && (!feature || features[feature]))
  .map(({ path }) => path)

describe.skipIf(!enabled)("web/next/src/components/shell/page-shell.tsx", () => {
  test.each([
    ["a laptop", 1440, 900],
    ["a phone", 390, 844],
  ])(
    "on %s every page places its header where the Users table page does",
    async (_, width, height) => {
      await withAgent(async (agent) => {
        // WHY: with no url, Bun would open its tabs in a Chrome that is already running here.
        await using view = new Bun.WebView({
          backend: { type: "chrome", url: false },
          height,
          width,
        })
        await view.navigate("about:blank")
        await view.cdp("Network.setCookies", {
          cookies: [...agent.cookies].map(([name, value]) => ({ name, url: WEB, value })),
        })
        const boxes: Record<string, Box> = {}
        for (const path of paths) {
          await view.navigate(`${WEB}${path}`)
          boxes[path] = await view.evaluate<Box>(HEADER_BOX)
        }
        const users = boxes["/console/users"]
        expect(boxes).toEqual(Object.fromEntries(paths.map((path) => [path, users])))
      })
    },
  )
})
