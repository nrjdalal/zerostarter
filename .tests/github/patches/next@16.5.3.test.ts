import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const utils = await Bun.file(web.resolve("next/dist/server/dynamic-rendering-utils.js")).text()

describe("next patch", () => {
  test("an already-aborted render's hanging promise carries a catch, so Bun's prerender logs no CLIENT_HOOK_DYNAMIC error", () => {
    const fn = utils.slice(utils.indexOf("function makeHangingPromiseWithError("))
    const start = fn.indexOf("if (signal.aborted) {")
    const aborted = fn.slice(start, fn.indexOf("}", start))
    expect(aborted).toContain(".catch(ignoreReject)")
  })
})
