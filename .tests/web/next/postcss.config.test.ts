import { expect, test } from "bun:test"
import { symlinkSync } from "node:fs"
import { createRequire } from "node:module"

import { join } from "pathe"

import { fromRoot } from "../../root"
import { tmpDir } from "../../tmp"

// WHY: only a Turbopack build gets the step
process.env.TURBOPACK = "1"
const { default: config } = await import(fromRoot("web/next/postcss.config.mjs"))
const unusedUi = config.plugins.find?.(
  (plugin: { postcssPlugin?: string }) => plugin.postcssPlugin === "unused-ui",
)
const plugin = createRequire(fromRoot("web/next/package.json")).resolve("@tailwindcss/postcss")
const load = createRequire(plugin)

const build = async (parts: Record<string, string>, page: string, env = "production") => {
  const web = tmpDir("css-parts")
  symlinkSync(fromRoot("web/next/node_modules"), join(web, "node_modules"))
  await Bun.write(join(web, "src/app/page.tsx"), page)
  // WHY: a project may take its docs out, so only a build with a docs part has a content folder
  if ("docs.tsx" in parts)
    await Bun.write(join(web, "content/docs/page.mdx"), `import { D } from "@/components/ui/docs"`)
  // WHY: a folder named like a file and a link that points nowhere are in real projects, and neither may stop the build
  await Bun.write(join(web, "src/app/llms.mdx/route.ts"), "")
  symlinkSync("nowhere", join(web, "src/app/.#page.tsx"))
  const names = Object.keys(parts)
  for (const [i, name] of names.entries())
    await Bun.write(join(web, "src/components/ui", name), `${parts[name]}\n"mt-[${i + 41}px]"`)

  const before = process.env.NODE_ENV
  Object.assign(process.env, { NODE_ENV: env })
  try {
    const { css, messages } = await load("postcss")([
      unusedUi,
      load(plugin)({ base: web, optimize: false }),
    ]).process(`@import "tailwindcss" source("${web}");`, {
      from: join(web, "src/app/globals.css"),
    })
    const styled = names.filter((_, i) => css.includes(`margin-top: ${i + 41}px`))
    return { messages, styled, web }
  } finally {
    Object.assign(process.env, { NODE_ENV: before })
  }
}

// WHY: a project may keep a postcss.config.mjs of its own, without this step
test.if(!!unusedUi)(
  "a production build styles each part in use, however it is imported, and no other",
  async () => {
    const parts = {
      "a.client.tsx": "",
      "charts/nested.tsx": "",
      "deep.tsx": "",
      "docs.tsx": "",
      "ending.tsx": "",
      "lazy.tsx": `import { Deep } from "./deep"`,
      "tone.ts": "",
      "unused.tsx": "",
    }
    const page = `
      import { Client } from "@/components/ui/a.client"
      import { Nested } from "@/components/ui/charts/nested"
      import { Ending } from "../components/ui/ending.js"
      import { tone } from "@/components/ui/tone"
      const Lazy = dynamic(() => import("@/components/ui/lazy"))`

    const { messages, styled, web } = await build(parts, page)
    expect(styled).toEqual(Object.keys(parts).filter((name) => name !== "unused.tsx"))
    // WHY: without this message a kept build cache misses a part that a content page starts to use
    expect(messages).toContainEqual({
      dir: join(web, "content"),
      glob: "**/*",
      type: "dir-dependency",
    })
    expect((await build(parts, page, "development")).styled).toEqual(Object.keys(parts))
  },
)

test.if(!!unusedUi)("a part that only another part in use imports keeps its style", async () => {
  // WHY: both ways round, since the order in which the folder is read must not matter
  for (const [first, next] of [
    ["a", "b"],
    ["b", "a"],
  ]) {
    const parts = {
      "a.tsx": `import "./${first === "a" ? "b" : "leaf"}"`,
      "b.tsx": `import "./${next === "b" ? "leaf" : "a"}"`,
      "leaf.tsx": "",
    }
    const { styled } = await build(parts, `import "@/components/ui/${first}"`)
    expect(styled).toEqual(Object.keys(parts))
  }
})

test.if(!!unusedUi)(
  "a barrel, and a path with a variable, keep the parts behind them",
  async () => {
    const barrel = { "index.ts": `export * from "./one"`, "one.tsx": "", "two.tsx": "" }
    expect((await build(barrel, `import { One } from "@/components/ui"`)).styled).toEqual([
      "index.ts",
      "one.tsx",
    ])

    const parts = { "charts/one.tsx": "", "icon-two.tsx": "" }
    for (const load of [
      "import(`@/components/ui/${name}`)",
      "import(`@/components/ui/charts/${name}`)",
      "import(`@/components/ui/icon-${name}`)",
      "import(`@/components/ui/${big ? 'a' : 'b'}`)",
      "import(`@/components/${folder}/${name}`)",
      'import("@/components/ui/" + name)',
      'import.meta.glob("../components/ui/**/*.tsx")',
      'require.context("../components/ui", true)',
    ])
      expect({ load, styled: (await build(parts, load)).styled }).toEqual({
        load,
        styled: Object.keys(parts),
      })
    expect((await build(parts, "fetch(`/files/${name}`)")).styled).toEqual([])
  },
)
