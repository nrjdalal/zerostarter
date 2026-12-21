import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"

import { Glob } from "bun"
import { dirname, join } from "pathe"

const root = join(import.meta.dir, "../..")
const read = (file: string) => readFileSync(join(root, file), "utf8")

const built = (JSON.parse(read("package.json")).workspaces as string[])
  .flatMap((pattern) => [...new Glob(`${pattern}/tsdown.config.ts`).scanSync({ cwd: root })])
  .map((file) => dirname(file))
  .sort()

describe.each(built)("%s", (dir) => {
  test("builds through definePackageConfig", () => {
    expect(read(`${dir}/tsdown.config.ts`)).toContain("definePackageConfig(")
  })

  test("exports every entry as a conditional map into dist, with no top-level types or main", () => {
    const pkg = JSON.parse(read(`${dir}/package.json`))
    expect(pkg.types).toBeUndefined()
    expect(pkg.main).toBeUndefined()
    expect(typeof pkg.exports).toBe("object")
    for (const [key, entry] of Object.entries(pkg.exports as Record<string, { default: string }>)) {
      expect(entry, key).toEqual({
        default: expect.stringMatching(/^\.\/dist\/.+\.mjs$/),
        types: entry.default?.replace(/\.mjs$/, ".d.mts"),
      })
    }
  })
})
