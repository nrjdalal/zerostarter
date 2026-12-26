import { describe, expect, test } from "bun:test"
import { symlinkSync } from "node:fs"

import { join } from "pathe"

import { git } from "./git"
import { root } from "./root"
import { tmpDir } from "./tmp"

const config = join(root, ".oxlintrc.jsonc")
const dir = tmpDir("oxlintrc")

const matching = (stdout: Buffer, rule: string) => {
  const { diagnostics } = JSON.parse(stdout.toString()) as {
    diagnostics: { code: string; filename: string; help: string }[]
  }
  return diagnostics.filter(({ code }) => code === rule)
}

const lint = async (source: string, rule: string) => {
  const file = join(dir, `${crypto.randomUUID()}.ts`)
  await Bun.write(file, source)
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", config, "--format", "json", file],
    { cwd: root, stderr: "pipe", stdout: "pipe" },
  )
  return matching(proc.stdout, rule)
}

const lintTree = async (files: Record<string, string>, rule = "eslint(no-restricted-imports)") => {
  const tree = join(dir, crypto.randomUUID())
  await Bun.write(join(tree, ".oxlintrc.jsonc"), Bun.file(config))
  symlinkSync(join(root, "node_modules"), join(tree, "node_modules"))
  symlinkSync(join(root, "packages"), join(tree, "packages"))
  for (const [path, text] of Object.entries(files)) await Bun.write(join(tree, path), text)
  const proc = Bun.spawnSync(
    [
      join(root, "node_modules/.bin/oxlint"),
      "-c",
      ".oxlintrc.jsonc",
      "--format",
      "json",
      ...Object.keys(files),
    ],
    { cwd: tree, stderr: "pipe", stdout: "pipe" },
  )
  return matching(proc.stdout, rule)
    .map(({ filename, help }) => `${filename}: ${help}`)
    .sort()
}

const ZOD_HELP = "Import Zod from @/lib/zod, which sets English messages first."

describe(".oxlintrc.jsonc", () => {
  test.each(["node:path", "path", "node:path/posix", "path/win32"])(
    "refuses an import from %s with the message use pathe",
    async (from) => {
      const found = await lint(
        `import { join } from "${from}"\nexport const at = join("a", "b")\n`,
        "eslint(no-restricted-imports)",
      )
      expect(found.map(({ help }) => help)).toEqual(["use pathe"])
    },
  )

  test("takes an import from pathe", async () => {
    expect(
      await lint(
        `import { join } from "pathe"\nexport const at = join("a", "b")\n`,
        "eslint(no-restricted-imports)",
      ),
    ).toEqual([])
  })

  test("object keys read id, the ids it points at, title, name, the rest A to Z, then timestamps", async () => {
    const rule = "perfectionist(sort-objects)"
    expect(await lint(`export const row = { title: "t", id: "1" }\n`, rule)).toHaveLength(1)
    expect(
      await lint(
        `export const row = { id: "1", userId: "u", title: "t", name: "n", value: "v", createdAt: 0, updatedAt: 0 }\n`,
        rule,
      ),
    ).toEqual([])
  })

  test("a web file that imports Zod directly is a lint error, and lib/zod.ts and the API may", async () => {
    expect(
      await lintTree({
        "api/hono/src/probe.ts": 'import { z } from "zod"\nexport const s = z.string()\n',
        "web/next/src/app/probe.tsx": 'import { z } from "zod"\nexport const s = z.string()\n',
        "web/next/src/components/probe-mini.tsx":
          'import * as z from "zod/mini"\nexport const s = z.string()\n',
        "web/next/src/lib/zod.ts": 'export * from "zod"\n',
      }),
    ).toEqual([
      `web/next/src/app/probe.tsx: ${ZOD_HELP}`,
      `web/next/src/components/probe-mini.tsx: ${ZOD_HELP}`,
    ])
  })

  test("ui/ keeps shadcn's export lists, and every other file exports at the declaration", async () => {
    const source = "const Card = () => null\nexport { Card }\n"
    const found = await lintTree(
      {
        "api/hono/src/probe.ts": source,
        "web/next/src/components/probe.tsx": source,
        "web/next/src/components/ui/probe.tsx": source,
      },
      "local(export-at-declaration)",
    )
    expect(found.map((line) => line.split(":")[0])).toEqual([
      "api/hono/src/probe.ts",
      "web/next/src/components/probe.tsx",
    ])
  })

  test("a page may ask for a field that the built site does not have", async () => {
    const files = {
      "dist/site-fields.mjs": 'export const name = "Acme"\n',
      "dist/site.mjs": 'export * as site from "./site-fields.mjs"\n',
      "page.ts":
        'import { site } from "./dist/site.mjs"\nexport const logo = "logo" in site && site.logo\n',
    }
    expect(await lintTree(files, "import(namespace)")).toEqual([])
  })

  test("a web file and lib/zod.ts still refuse node:path under the Zod overrides", async () => {
    const source = 'import { join } from "node:path"\nexport const at = join("a", "b")\n'
    expect(
      await lintTree({
        "web/next/src/app/probe.ts": source,
        "web/next/src/lib/zod.ts": `${source}export * from "zod"\n`,
      }),
    ).toEqual(["web/next/src/app/probe.ts: use pathe", "web/next/src/lib/zod.ts: use pathe"])
  })
})

// WHY: func-style "expression" never flags a default-exported declaration, so this holds the `const Page = () => ...` plus `export default Page` shape.
test("no file default-exports a function declaration", async () => {
  const tracked = git(
    root,
    "ls-files",
    "-z",
    "*.ts",
    "*.tsx",
    "*.js",
    "*.jsx",
    "*.mjs",
    "*.mts",
    "*.cjs",
  )
    .split("\0")
    .filter(Boolean)
  expect(tracked.length).toBeGreaterThan(0)
  const offenders: string[] = []
  for (const file of tracked) {
    if (/export default (async )?function\b/.test(await Bun.file(join(root, file)).text()))
      offenders.push(file)
  }
  expect(offenders.sort()).toEqual([])
})
