import { writeFile } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"

import { definePackageConfig } from "@packages/tooling/tsdown"

const DIST = `${import.meta.dirname}/dist`

// WHY: a page loads a module whole, so each sentence ships as a module of its own and a page loads only the ones it says. A file that holds more than plain values ships whole.
const splitErrors = async () => {
  const values = Object.entries(await import(`${DIST}/errors.mjs?${Date.now()}`))
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(values)), values)) return
  for (const [name, value] of values)
    await writeFile(`${DIST}/${name}.mjs`, `export const ${name} = ${JSON.stringify(value)}\n`)
  await writeFile(
    `${DIST}/errors.mjs`,
    values.map(([name]) => `export { ${name} } from "./${name}.mjs"\n`).join(""),
  )
}

// WHY: a file goes in this package only when both the API and the web app import it; packages/auth counts as the API.
export default definePackageConfig({ entry: ["src/errors.ts"], onDone: splitErrors })
