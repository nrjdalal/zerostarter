import { expect, test } from "bun:test"

import { Glob } from "bun"
import { basename, join } from "pathe"

import { fromRoot } from "../../../../root"

const ROOT = fromRoot("web/next/src/components")

const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()

test("a component file with one export is named for that export", async () => {
  const transpiler = new Bun.Transpiler({ loader: "tsx" })
  const mismatched: string[] = []
  let single = 0
  for await (const file of new Glob("**/*.{ts,tsx}").scan(ROOT)) {
    const { exports } = transpiler.scan(await Bun.file(join(ROOT, file)).text())
    if (exports.length !== 1) continue
    single++
    const [name] = exports
    if (kebab(name!) !== basename(file).replace(/\.tsx?$/, ""))
      mismatched.push(`${file} exports ${name}`)
  }
  expect(single).toBeGreaterThan(20)
  expect(mismatched).toEqual([])
})
