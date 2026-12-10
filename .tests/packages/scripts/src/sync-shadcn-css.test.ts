import { afterEach, beforeEach, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { dirname, join } from "pathe"

import {
  LOCAL_IMPORT,
  PACKAGE_IMPORT,
  vendorShadcnCss,
} from "../../../../packages/scripts/src/sync-shadcn-css"

let web: string

const file = (path: string, text: string) => {
  mkdirSync(join(web, dirname(path)), { recursive: true })
  writeFileSync(join(web, path), text)
}

const read = (path: string) => Bun.file(join(web, path)).text()

const vendor = (globals = "src/app/globals.css") => vendorShadcnCss(web, join(web, globals))

// A stand-in for the shadcn package that sync:shadcn's init installs: its exports map, licence and tailwind.css.
const shadcn = (license = "MIT License\n\nCopyright (c) 2023 shadcn\n") => {
  file(
    "node_modules/shadcn/package.json",
    JSON.stringify({
      name: "shadcn",
      exports: { "./tailwind.css": "./dist/tailwind.css" },
      version: "9.9.9",
    }),
  )
  file("node_modules/shadcn/LICENSE.md", license)
  file("node_modules/shadcn/dist/tailwind.css", "@custom-variant data-open {}\n")
}

beforeEach(() => {
  web = realpathSync(mkdtempSync(join(tmpdir(), "sync-shadcn-css-")))
})

afterEach(() => {
  rmSync(web, { force: true, recursive: true })
})

test("vendors the installed tailwind.css with its version, licence and copyright", async () => {
  shadcn()
  file("src/app/globals.css", `@import "tailwindcss";\n${LOCAL_IMPORT}\n`)
  await vendor()
  expect(await read("src/app/shadcn.css")).toBe(
    "/* Vendored from shadcn@9.9.9, https://github.com/shadcn-ui/ui/blob/shadcn@9.9.9/packages/shadcn/src/tailwind.css. MIT License, Copyright (c) 2023 shadcn. bun run sync:shadcn rewrites this file; listed in packages/scripts/src/pins.json. */\n@custom-variant data-open {}\n",
  )
  expect(await read("src/app/globals.css")).toBe(`@import "tailwindcss";\n${LOCAL_IMPORT}\n`)
})

test("writes the copy beside the Tailwind CSS file components.json names", async () => {
  shadcn()
  file("src/styles/app.css", `${PACKAGE_IMPORT}\n`)
  expect(await vendor("src/styles/app.css")).toBe(join(web, "src/styles/shadcn.css"))
  expect(await read("src/styles/app.css")).toBe(`${LOCAL_IMPORT}\n`)
  expect(existsSync(join(web, "src/app/shadcn.css"))).toBe(false)
})

test("points init's package import at the local copy", async () => {
  shadcn()
  file("src/app/globals.css", `@import "tailwindcss";\n${PACKAGE_IMPORT}\n\n@theme inline {}\n`)
  await vendor()
  expect(await read("src/app/globals.css")).toBe(
    `@import "tailwindcss";\n${LOCAL_IMPORT}\n\n@theme inline {}\n`,
  )
})

test("drops init's re-added package import when the local one is already there, so one copy stays", async () => {
  shadcn()
  file("src/app/globals.css", `@import "tailwindcss";\n${PACKAGE_IMPORT}\n${LOCAL_IMPORT}\n`)
  await vendor()
  expect(await read("src/app/globals.css")).toBe(`@import "tailwindcss";\n${LOCAL_IMPORT}\n`)
})

test("fails when globals.css imports neither", async () => {
  shadcn()
  file("src/app/globals.css", `@import "tailwindcss";\n`)
  await expect(vendor()).rejects.toThrow("is in")
})

test("fails when shadcn's licence is no longer the MIT License", async () => {
  shadcn("Apache License\n")
  file("src/app/globals.css", `${LOCAL_IMPORT}\n`)
  await expect(vendor()).rejects.toThrow("not the MIT License")
})

test("two syncs in a row leave one import line and one copy, and remove the installed package", async () => {
  const keyframes = "@keyframes accordion-down {}\n"
  for (const round of [1, 2]) {
    shadcn()
    file("node_modules/shadcn/dist/tailwind.css", keyframes)
    // what init does each round: puts its package import back above the theme
    const css =
      round === 1
        ? `@import "tailwindcss";\n${PACKAGE_IMPORT}\n`
        : await read("src/app/globals.css")
    file(
      "src/app/globals.css",
      round === 1
        ? css
        : css.replace('@import "tailwindcss";\n', `@import "tailwindcss";\n${PACKAGE_IMPORT}\n`),
    )
    await vendor()
  }
  const globals = await read("src/app/globals.css")
  expect(globals.split(LOCAL_IMPORT).length - 1).toBe(1)
  expect(globals).not.toContain(PACKAGE_IMPORT)
  expect((await read("src/app/shadcn.css")).split("@keyframes accordion-down").length - 1).toBe(1)
  expect(existsSync(join(web, "node_modules/shadcn"))).toBe(false)
})

test("fails, and keeps the old copy, when the installed shadcn has no tailwind.css", async () => {
  shadcn()
  rmSync(join(web, "node_modules/shadcn/dist/tailwind.css"))
  file("src/app/shadcn.css", "old\n")
  file("src/app/globals.css", `${PACKAGE_IMPORT}\n`)
  await expect(vendor()).rejects.toThrow()
  expect(await read("src/app/shadcn.css")).toBe("old\n")
  expect(await read("src/app/globals.css")).toBe(`${PACKAGE_IMPORT}\n`)
})

test("fails when shadcn no longer exports tailwind.css", async () => {
  shadcn()
  file(
    "node_modules/shadcn/package.json",
    JSON.stringify({ name: "shadcn", exports: {}, version: "9.9.9" }),
  )
  file("src/app/globals.css", `${PACKAGE_IMPORT}\n`)
  await expect(vendor()).rejects.toThrow("does not resolve")
})
