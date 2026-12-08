import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

const config = join(import.meta.dir, "../.oxlintrc.jsonc")
const dir = mkdtempSync(join(tmpdir(), "oxlintrc-"))

afterAll(() => rmSync(dir, { force: true, recursive: true }))

const lint = async (source: string) => {
  const file = join(dir, `${crypto.randomUUID()}.ts`)
  await Bun.write(file, source)
  const proc = Bun.spawnSync(
    [process.execPath, "x", "oxlint", "-c", config, "--format", "json", file],
    { cwd: join(import.meta.dir, ".."), stderr: "pipe", stdout: "pipe" },
  )
  const { diagnostics } = JSON.parse(proc.stdout.toString()) as {
    diagnostics: { code: string; help: string }[]
  }
  return diagnostics
    .filter(({ code }) => code === "eslint(no-restricted-imports)")
    .map(({ help }) => help)
}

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
