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

  test("every page loads a stand-in for URL.canParse alone, the one part a browser that Next supports can lack", async () => {
    const standIns = web.resolve("next/dist/build/polyfills/polyfill-module.js")
    expect((await Bun.file(standIns).text()).trim()).toBe(
      `"canParse"in URL||(URL.canParse=function(t,r){try{return!!new URL(t,r)}catch(t){return!1}});`,
    )
  })
})
