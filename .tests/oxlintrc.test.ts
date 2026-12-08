import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

const root = join(import.meta.dir, "..")
const config = join(root, ".oxlintrc.jsonc")
const dir = mkdtempSync(join(tmpdir(), "oxlintrc-"))

afterAll(() => rmSync(dir, { force: true, recursive: true }))

const restricted = (stdout: Buffer) => {
  const { diagnostics } = JSON.parse(stdout.toString()) as {
    diagnostics: { code: string; filename: string; help: string }[]
  }
  return diagnostics.filter(({ code }) => code === "eslint(no-restricted-imports)")
}

const lint = async (source: string) => {
  const file = join(dir, `${crypto.randomUUID()}.ts`)
  await Bun.write(file, source)
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", config, "--format", "json", file],
    { cwd: root, stderr: "pipe", stdout: "pipe" },
  )
  return restricted(proc.stdout).map(({ help }) => help)
}

const lintTree = async (files: Record<string, string>) => {
  const tree = join(dir, crypto.randomUUID())
  await Bun.write(join(tree, ".oxlintrc.jsonc"), Bun.file(config))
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
  return restricted(proc.stdout)
    .map(({ filename, help }) => `${filename}: ${help}`)
    .sort()
}

const ZOD_HELP = "Import Zod from @/lib/zod, which sets English messages first."

describe(".oxlintrc.jsonc", () => {
  test.each(["node:path", "path", "node:path/posix", "path/win32"])(
    "refuses an import from %s with the message use pathe",
    async (from) => {
      const helps = await lint(`import { join } from "${from}"\nexport const at = join("a", "b")\n`)
      expect(helps).toEqual(["use pathe"])
    },
  )

  test("takes an import from pathe", async () => {
    expect(await lint(`import { join } from "pathe"\nexport const at = join("a", "b")\n`)).toEqual(
      [],
    )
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
  const root = join(import.meta.dir, "..")
  const tracked = Bun.spawnSync(
    ["git", "ls-files", "-z", "*.ts", "*.tsx", "*.js", "*.jsx", "*.mjs", "*.mts", "*.cjs"],
    { cwd: root },
  )
    .stdout.toString()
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
