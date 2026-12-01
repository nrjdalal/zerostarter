import { expect, test } from "bun:test"
import { join } from "node:path"

import { webApp } from "../../../../packages/scripts/src/web-app"

const root = join(import.meta.dir, "../../../..")

test("a script run in a web app's folder serves that app", () => {
  expect(webApp(join(root, "web/start"))).toBe(join(root, "web/start"))
  expect(webApp(join(root, "web/next"))).toBe(join(root, "web/next"))
})

test("a script run anywhere else serves web/next", () => {
  expect(webApp(root)).toBe(join(root, "web/next"))
  expect(webApp(join(root, "packages/scripts"))).toBe(join(root, "web/next"))
  expect(webApp(join(root, "web/start/src"))).toBe(join(root, "web/next"))
})
