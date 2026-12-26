import { expect, test } from "bun:test"
import { cpSync, symlinkSync } from "node:fs"

import { $ } from "bun"
import { join } from "pathe"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

const HEAD = `import type { FeatureKey } from "./features"\nexport const site = {\n  name: "Acme",\n`
const TAIL = `} as const\nexport const features: Partial<Record<FeatureKey, boolean>> = { blog: true }\n`

const built = async (field: string) => {
  const dir = tmpDir("config-")
  for (const path of ["package.json", "src", "tsdown.config.ts"])
    cpSync(fromRoot(`packages/config/${path}`), join(dir, path), { recursive: true })
  symlinkSync(fromRoot("packages/config/node_modules"), join(dir, "node_modules"))
  await Bun.write(
    join(dir, "tsconfig.json"),
    await Bun.file(fromRoot("packages/config/tsconfig.json")).text(),
  )
  await Bun.write(join(dir, "src/site.ts"), `${HEAD}${field}${TAIL}`)
  await $`bun run build`.cwd(dir).quiet()
  await Bun.write(
    join(dir, "page.ts"),
    `import { features, site } from "./dist/site.mjs"\nconsole.log(site.name, features.blog)`,
  )
  await Bun.write(
    join(dir, "read.ts"),
    `import { site } from "./dist/site.mjs"\nconsole.log(site.text)`,
  )
  const page = await Bun.build({ entrypoints: [join(dir, "page.ts")], minify: true })
  return {
    page: (await page.outputs[0]?.text()) ?? "",
    text: (
      await $`bun read.ts`
        .cwd(dir)
        .env({ ...process.env, SITE_TEXT: "set later" })
        .text()
    ).trim(),
  }
}

test("a page that reads one field of site loads no other field", async () => {
  const { page, text } = await built('  text: "a long text, with `process.env` in it",\n')
  expect(page).toContain("Acme")
  expect(page).not.toContain("a long text")
  expect(text).toBe("a long text, with `process.env` in it")
})

test("a site that reads env ships whole, so its value is the one at run time", async () => {
  expect((await built('  text: process.env.SITE_TEXT ?? "none",\n')).text).toBe("set later")
  expect((await built("  text: `it is ${process.env.SITE_TEXT}`,\n")).text).toBe("it is set later")
})
