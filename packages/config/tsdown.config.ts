import { readFile, rename, writeFile } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"
import { runInNewContext } from "node:vm"

import { definePackageConfig } from "@packages/tooling/tsdown"

const DIST = `${import.meta.dirname}/dist`

// WHY: a bundler drops an unused export but never an unused key, so each field of site ships as an export of its own. The split fixes each value at build time, so a site that reads env, an import or the clock, or holds a function, ships whole.
const splitSite = async () => {
  const code = await readFile(`${DIST}/site.mjs`, "utf8")
  let site: object
  try {
    const script = code.replace(/export\s*\{[^}]*?(\w+) as site\b[^}]*\};?\s*$/, "$1")
    site = structuredClone(runInNewContext(script, { Date: undefined }))
  } catch {
    return
  }
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(site)), site)) return
  const fields = Object.entries(site).map(
    ([key, value], i) => `const v${i} = ${JSON.stringify(value)}\nexport { v${i} as "${key}" }`,
  )
  await rename(`${DIST}/site.mjs`, `${DIST}/site-source.mjs`)
  await writeFile(`${DIST}/site-fields.mjs`, fields.join("\n"))
  await writeFile(
    `${DIST}/site.mjs`,
    'export * from "./site-source.mjs"\nexport * as site from "./site-fields.mjs"\n',
  )
}

export default definePackageConfig({
  entry: ["src/console.ts", "src/features.ts", "src/limits.ts", "src/site.ts"],
  onDone: splitSite,
})
