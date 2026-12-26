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

test("a production build makes no style for a part that no file imports, and dev makes it for each part", async () => {
  const web = tmpDir("css-parts")
  const { default: config } = await import(fromRoot("web/next/postcss.config.mjs"))
  const plugin = createRequire(fromRoot("web/next/package.json")).resolve("@tailwindcss/postcss")
  const load = createRequire(plugin)
  symlinkSync(fromRoot("web/next/node_modules"), join(web, "node_modules"))
  for (const [file, text] of Object.entries({
    "content/docs/page.mdx": `import { Docs } from "@/components/ui/docs"`,
    "src/app/page.tsx": `const Lazy = dynamic(() => import("@/components/ui/lazy"))`,
    "src/components/ui/deep.tsx": `<p className="mt-[43px]" />`,
    "src/components/ui/docs.tsx": `<p className="mt-[41px]" />`,
    "src/components/ui/lazy.tsx": `import { Deep } from "./deep"\n<p className="mt-[42px]" />`,
    "src/components/ui/unused.tsx": `<p className="mt-[44px]" />`,
  }))
    await Bun.write(join(web, file), text)

  const styled = async (env: string) => {
    const before = process.env.NODE_ENV
    Object.assign(process.env, { NODE_ENV: env })
    try {
      const from = join(web, "src/app/globals.css")
      const tailwind = load(plugin)({ base: web, optimize: false })
      const built = await load("postcss")([config.plugins[0], tailwind]).process(
        `@import "tailwindcss" source("${web}"); /* ${env} */`,
        { from },
      )
      return [41, 42, 43, 44].filter((px) => built.css.includes(`margin-top: ${px}px`))
    } finally {
      Object.assign(process.env, { NODE_ENV: before })
    }
  }

  expect(await styled("production")).toEqual([41, 42, 43])
  expect(await styled("development")).toEqual([41, 42, 43, 44])
})
