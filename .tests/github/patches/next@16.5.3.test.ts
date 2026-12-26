import { describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../root"

const web = createRequire(fromRoot("web/next/package.json"))
const file = (path: string) => Bun.file(web.resolve(`next/dist/${path}`)).text()
const utils = await file("server/dynamic-rendering-utils.js")

describe("next patch", () => {
  test("an already-aborted render's hanging promise carries a catch, so Bun's prerender logs no CLIENT_HOOK_DYNAMIC error", () => {
    const fn = utils.slice(utils.indexOf("function makeHangingPromiseWithError("))
    const start = fn.indexOf("if (signal.aborted) {")
    const aborted = fn.slice(start, fn.indexOf("}", start))
    expect(aborted).toContain(".catch(ignoreReject)")
  })

  test("every page loads a stand-in for URL.canParse alone, the one part a browser that Next supports can lack", async () => {
    expect((await file("build/polyfills/polyfill-module.js")).trim()).toBe(
      `"canParse"in URL||(URL.canParse=function(t,r){try{return!!new URL(t,r)}catch(t){return!1}});`,
    )
  })
})
