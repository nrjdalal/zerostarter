import { expect, test } from "bun:test"
import { cpSync, symlinkSync } from "node:fs"
import { createRequire } from "node:module"

import { join } from "pathe"

import { fromRoot } from "../../../../root"
import { tmpDir } from "../../../../tmp"

const css = await Bun.file(fromRoot("web/next/src/app/globals.css")).text()

test("an overlay keeps its fade and drops its scale when the visitor asks for reduced motion", () => {
  const reduce = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
  expect(reduce).toMatch(/--tw-enter-scale: 1 !important;\s*--tw-exit-scale: 1 !important;/)
})

test("light muted text holds 4.5:1 on the muted background, so it is darker than shadcn's 0.556", () => {
  const light = css.slice(css.indexOf(":root {"), css.indexOf(".dark {"))
  expect(light).toContain("--muted-foreground: oklch(0.54 0 0);")
})

test("a class in the app's source gets a style, and one that only a docs page names gets none", async () => {
  const web = tmpDir("css")
  const plugin = createRequire(fromRoot("web/next/package.json")).resolve("@tailwindcss/postcss")
  const load = createRequire(plugin)
  for (const file of ["globals.css", "shadcn.css"])
    cpSync(fromRoot("web/next/src/app", file), join(web, "src/app", file))
  symlinkSync(fromRoot("web/next/node_modules"), join(web, "node_modules"))
  await Bun.write(join(web, "src/app/page.tsx"), '<p className="mt-[41px]" />')
  await Bun.write(join(web, "content/docs/page.mdx"), '<p className="mt-[42px]" />')

  const from = join(web, "src/app/globals.css")
  const tailwind = load(plugin)({ base: web, optimize: false })
  const built = await load("postcss")([tailwind]).process(css, { from })

  expect(built.css).toContain("margin-top: 41px")
  expect(built.css).not.toContain("margin-top: 42px")
})

test("the step that leaves out unused parts runs before Tailwind", async () => {
  process.env.TURBOPACK = "1"
  const { default: config } = await import(fromRoot("web/next/postcss.config.mjs"))
  expect(config.plugins[0].postcssPlugin).toBe("unused-ui")
  expect(config.plugins[1]).toBe("@tailwindcss/postcss")

  // WHY: Webpack and Vite read this file too, and stop on the step
  delete process.env.TURBOPACK
  const other = await import(fromRoot("web/next/postcss.config.mjs?other"))
  expect(other.default.plugins).toEqual({ "@tailwindcss/postcss": {} })
})
