import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB } from "../../stack"

const PNG = "/marketing/docs/release/workflow-permissions.png"

describe.skipIf(!enabled)("web/next/next.config.ts", () => {
  test("the image optimizer answers a PNG in the first format the browser accepts", async () => {
    const visitor = new Client(WEB)
    for (const [accept, type] of [
      ["image/avif,image/webp", "image/avif"],
      ["image/webp", "image/webp"],
      ["*/*", "image/png"],
    ]) {
      const response = await visitor.fetch(
        `/_next/image?url=${encodeURIComponent(PNG)}&w=640&q=75`,
        {
          headers: { accept },
        },
      )
      expect(response.status, accept).toBe(200)
      expect(response.headers.get("content-type"), accept).toBe(type)
    }
  })
})
