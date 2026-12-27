import { readFile, writeFile } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"

import { definePackageConfig } from "@packages/tooling/tsdown"

const DIST = `${import.meta.dirname}/dist`

// WHY: a bundler drops an unused export but never an unused key, so each field of site ships as an export of its own. The split fixes each value at build time, so a site that takes any name from outside its file, or holds more than plain values, ships whole.
const splitSite = async () => {
  const code = await readFile(`${DIST}/site.mjs`, "utf8")
  const [, body, list = ""] = code.match(/^([\s\S]*)export\s*\{([^}]*)\};?\s*$/) ?? []
  const name = list.match(/([\w$]+) as site\b/)?.[1]
  let fields: string[]
  let outside = false
  const scope = new Proxy({}, { has: () => ((outside = true), false) })
  try {
    const site: object = new Function("scope", `with(scope){${body}return ${name}}`)(scope)
    if (!isDeepStrictEqual(JSON.parse(JSON.stringify(site)), site) || outside) return
    fields = Object.entries(site).map(
      ([key, value], i) =>
        `const v${i} = ${JSON.stringify(value)}\nexport { v${i} as ${JSON.stringify(key)} }\n`,
    )
  } catch {
    return
  }
  await writeFile(`${DIST}/site-fields.mjs`, fields.join(""))
  await writeFile(
    `${DIST}/site.mjs`,
    `${body}export{${list.replace(/[\w$]+ as site\b,?/, "")}}\nexport * as site from "./site-fields.mjs"\n`,
  )
}

export default definePackageConfig({
  entry: ["src/console.ts", "src/features.ts", "src/files.ts", "src/limits.ts", "src/site.ts"],
  onDone: splitSite,
})
