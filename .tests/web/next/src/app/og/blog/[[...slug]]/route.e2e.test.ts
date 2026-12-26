import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../../packages/config/src/site"
import { Client, dev, enabled, WEB } from "../../../../../../../stack"

if (features.blog) {
  describe.skipIf(!enabled)("web/next/src/app/og/blog/[[...slug]]/route.tsx", () => {
    test("the blog images render", async () => {
      const visitor = new Client(WEB)
      const html = await (await visitor.fetch("/blog")).text()
      const link = html.match(/href="\/blog\/([^"/]+)"/)
      expect(link, "the index links at least one post").not.toBeNull()
      for (const path of ["/og/blog", `/og/blog/${link ? link[1] : "missing"}`]) {
        const response = await visitor.fetch(path)
        expect(response.status, path).toBe(200)
        expect(response.headers.get("content-type"), path).toContain("image/png")
      }
    })

    test("an unknown post has no image, and is looked up again a minute later", async () => {
      const response = await new Client(WEB).fetch("/og/blog/nothing-here")
      expect(response.status).toBe(404)
      if (!dev) expect(response.headers.get("cache-control")).toContain("s-maxage=60,")
    })
  })
}
