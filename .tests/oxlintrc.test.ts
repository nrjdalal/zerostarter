import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const OXLINT = join(ROOT, "node_modules/.bin/oxlint")

const lint = async (files: Record<string, string>) => {
  const dir = await mkdtemp(join(tmpdir(), "oxlintrc-"))
  try {
    await Bun.write(join(dir, ".oxlintrc.jsonc"), Bun.file(join(ROOT, ".oxlintrc.jsonc")))
    for (const [path, text] of Object.entries(files)) await Bun.write(join(dir, path), text)
    const proc = Bun.spawn(
      [OXLINT, "-c", ".oxlintrc.jsonc", "--format", "unix", ...Object.keys(files)],
      {
        cwd: dir,
        stderr: "pipe",
        stdout: "pipe",
      },
    )
    const [out] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
    return out
  } finally {
    await rm(dir, { force: true, recursive: true })
  }
}

test("a web file that imports Zod directly is a lint error, and lib/zod.ts and the API may", async () => {
  const out = await lint({
    "api/hono/src/probe.ts": 'import { z } from "zod"\nexport const s = z.string()\n',
    "web/next/src/app/probe.tsx": 'import { z } from "zod"\nexport const s = z.string()\n',
    "web/next/src/components/probe-mini.tsx":
      'import * as z from "zod/mini"\nexport const s = z.string()\n',
    "web/next/src/lib/zod.ts": 'export * from "zod"\n',
  })
  const flagged = out
    .split("\n")
    .filter((line) => line.includes("no-restricted-imports"))
    .map((line) => line.split(":")[0])
  expect(flagged.sort()).toEqual([
    "web/next/src/app/probe.tsx",
    "web/next/src/components/probe-mini.tsx",
  ])
})
