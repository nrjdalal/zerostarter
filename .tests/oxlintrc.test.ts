import { describe, expect, test } from "bun:test"
import { symlinkSync } from "node:fs"

import { join } from "pathe"

import { git } from "./git"
import { root } from "./root"
import { tmpDir } from "./tmp"

const config = join(root, ".oxlintrc.jsonc")
const dir = tmpDir("oxlintrc")

const BANNED = ["node:path", "path", "node:path/posix", "path/win32"]
const joinFrom = (from: string) =>
  `import { join } from "${from}"\nexport const at = join("a", "b")\n`
const LIST = "const Card = () => null\nexport { Card }\n"
const ZOD_HELP = "Import Zod from @/lib/zod, which sets English messages first."

const probes: Record<string, string> = {
  ...Object.fromEntries(BANNED.map((from, i) => [`api/hono/src/banned-${i}.ts`, joinFrom(from)])),
  "api/hono/src/keys-mixed.ts": `export const row = { title: "t", id: "1" }\n`,
  "api/hono/src/keys-sorted.ts": `export const row = { id: "1", userId: "u", title: "t", name: "n", value: "v", createdAt: 0, updatedAt: 0 }\n`,
  "api/hono/src/list.ts": LIST,
  "api/hono/src/pathe.ts": joinFrom("pathe"),
  "api/hono/src/zod.ts": 'import { z } from "zod"\nexport const s = z.string()\n',
  "web/next/src/app/path.ts": joinFrom("node:path"),
  "web/next/src/app/sorted.ts":
    "export const at = (list: number[]) => [list.toReversed(), list.toSorted(), list.toSpliced(0, 1)]\n",
  "web/next/src/app/zod.tsx": 'import { z } from "zod"\nexport const s = z.string()\n',
  "web/next/src/components/list.tsx": LIST,
  "web/next/src/components/ui/list.tsx": LIST,
  "web/next/src/components/zod-mini.tsx":
    'import * as z from "zod/mini"\nexport const s = z.string()\n',
  "web/next/src/lib/zod-content.ts": 'export { z } from "zod/mini"\n',
  "web/next/src/lib/zod.ts": `${joinFrom("node:path")}export * from "zod"\n`,
}

// WHY: starting the linter is what costs the time here, so one run reads every probe
await Bun.write(join(dir, ".oxlintrc.jsonc"), Bun.file(config))
symlinkSync(join(root, "node_modules"), join(dir, "node_modules"))
symlinkSync(join(root, "packages"), join(dir, "packages"))
for (const [path, text] of Object.entries(probes)) await Bun.write(join(dir, path), text)
const proc = Bun.spawnSync(
  [
    join(root, "node_modules/.bin/oxlint"),
    "-c",
    ".oxlintrc.jsonc",
    "--format",
    "json",
    ...Object.keys(probes),
  ],
  { cwd: dir, stderr: "pipe", stdout: "pipe" },
)
const { diagnostics }: { diagnostics: { code: string; filename: string; help: string }[] } =
  JSON.parse(proc.stdout.toString())

const IMPORTS = "eslint(no-restricted-imports)"

const helps = (file: string, rule: string) => {
  expect(Object.keys(probes)).toContain(file)
  return diagnostics
    .filter(({ code, filename }) => code === rule && filename === file)
    .map(({ help }) => help)
}

describe(".oxlintrc.jsonc", () => {
  test.each(BANNED.map((from, i) => [from, i] as const))(
    "refuses an import from %s with the message use pathe",
    (_, i) => {
      expect(helps(`api/hono/src/banned-${i}.ts`, IMPORTS)).toEqual(["use pathe"])
    },
  )

  test("takes an import from pathe", () => {
    expect(helps("api/hono/src/pathe.ts", IMPORTS)).toHaveLength(0)
  })

  test("object keys read id, the ids it points at, title, name, the rest A to Z, then timestamps", () => {
    const rule = "perfectionist(sort-objects)"
    expect(helps("api/hono/src/keys-mixed.ts", rule)).toHaveLength(1)
    expect(helps("api/hono/src/keys-sorted.ts", rule)).toHaveLength(0)
  })

  test("a web file that imports Zod directly is a lint error, and lib/zod.ts, lib/zod-content.ts and the API may", () => {
    expect(helps("web/next/src/app/zod.tsx", IMPORTS)).toEqual([ZOD_HELP])
    expect(helps("web/next/src/components/zod-mini.tsx", IMPORTS)).toEqual([ZOD_HELP])
    expect(helps("api/hono/src/zod.ts", IMPORTS)).toHaveLength(0)
    expect(helps("web/next/src/lib/zod-content.ts", IMPORTS)).toHaveLength(0)
    expect(helps("web/next/src/lib/zod.ts", IMPORTS)).not.toContain(ZOD_HELP)
  })

  test("ui/ keeps shadcn's export lists, and every other file exports at the declaration", () => {
    const rule = "local(export-at-declaration)"
    expect(helps("api/hono/src/list.ts", rule)).toHaveLength(1)
    expect(helps("web/next/src/components/list.tsx", rule)).toHaveLength(1)
    expect(helps("web/next/src/components/ui/list.tsx", rule)).toHaveLength(0)
  })

  test("a web file calls no list method that Firefox 111 lacks", () => {
    const rule = "eslint(no-restricted-properties)"
    expect(helps("web/next/src/app/sorted.ts", rule)).toHaveLength(3)
  })

  test("a web file and lib/zod.ts still refuse node:path under the Zod overrides", () => {
    expect(helps("web/next/src/app/path.ts", IMPORTS)).toEqual(["use pathe"])
    expect(helps("web/next/src/lib/zod.ts", IMPORTS)).toEqual(["use pathe"])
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
