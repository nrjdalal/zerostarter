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
