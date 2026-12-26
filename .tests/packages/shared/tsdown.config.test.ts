import { expect, test } from "bun:test"
import { cpSync, symlinkSync } from "node:fs"

import { $ } from "bun"
import { join } from "pathe"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

const build = async (source: string) => {
  const dir = tmpDir("shared-")
  for (const path of ["package.json", "tsconfig.json", "tsdown.config.ts"])
    cpSync(fromRoot(`packages/shared/${path}`), join(dir, path))
  symlinkSync(fromRoot("packages/shared/node_modules"), join(dir, "node_modules"))
  await Bun.write(join(dir, "src/errors.ts"), source)
  await $`bun run build`.cwd(dir).quiet()
  return dir
}

const TWO = 'export const GONE = "It is gone."\nexport const LATE = "It is late."\n'

test("each sentence is a module of its own, so a page loads only the ones it says", async () => {
  const dir = await build(TWO)
  expect(await Bun.file(join(dir, "dist/errors.mjs")).text()).not.toContain("It is")
  expect(await Bun.file(join(dir, "dist/GONE.mjs")).text()).not.toContain("late")
  expect({ ...(await import(join(dir, "dist/errors.mjs"))) }).toEqual({
    GONE: "It is gone.",
    LATE: "It is late.",
  })
})

test("a file that holds a function ships whole, so it works as written", async () => {
  const dir = await build(`${TWO}export const atMost = (max: number) => \`At most \${max}.\`\n`)
  const { GONE, atMost } = await import(join(dir, "dist/errors.mjs"))
  expect([GONE, atMost(3)]).toEqual(["It is gone.", "At most 3."])
})
