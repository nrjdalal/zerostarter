import { expect, test } from "bun:test"
import { cpSync, symlinkSync } from "node:fs"

import { $ } from "bun"
import { join } from "pathe"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

const build = async (text: string, more = "") => {
  const dir = tmpDir("config-")
  for (const path of ["package.json", "src", "tsconfig.json", "tsdown.config.ts"])
    cpSync(fromRoot(`packages/config/${path}`), join(dir, path), { recursive: true })
  symlinkSync(fromRoot("packages/config/node_modules"), join(dir, "node_modules"))
  await Bun.write(
    join(dir, "src/site.ts"),
    `export const site = { name: "Acme", text: ${text} } as const\nexport const features = { blog: true }\n${more}`,
  )
  await $`bun run build`.cwd(dir).quiet()
  return dir
}

const read = async (dir: string, value: string) => {
  await Bun.write(
    join(dir, "read.ts"),
    `import * as all from "./dist/site.mjs"\nconsole.log(String(${value}))`,
  )
  return (
    await $`bun read.ts`
      .cwd(dir)
      .env({ ...process.env, SITE_TEXT: "set later" })
      .text()
  ).trim()
}

test("a page that reads one field of site loads no other field", async () => {
  const text = "a long text, known as site, with process.env and `ticks` in it"
  const dir = await build(JSON.stringify(text), "export default site\n")
  await Bun.write(
    join(dir, "page.ts"),
    `import { features, site } from "./dist/site.mjs"\nconsole.log(site.name, features.blog)`,
  )
  const page = await Bun.build({ entrypoints: [join(dir, "page.ts")], minify: true })
  const code = await page.outputs[0]?.text()
  expect(code).toContain("Acme")
  expect(code).not.toContain("a long text")
  expect(await read(dir, "all.site.text")).toBe(text)
  expect(await read(dir, "all.default.text")).toBe(text)
})

test.each([
  ['process.env.SITE_TEXT ?? "none"', "set later"],
  ["`it is ${process.env.SITE_TEXT}`", "it is set later"],
  ['typeof process === "undefined" ? "none" : process.env.SITE_TEXT', "set later"],
  ['new (class { toString() { return "a method" } })()', "a method"],
  ["12n", "12"],
])("a site that holds %s ships whole, so it reads as written", async (text, value) => {
  expect(await read(await build(text), "all.site.text")).toBe(value)
})
