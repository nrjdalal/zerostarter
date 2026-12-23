import { afterAll } from "bun:test"
import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

export const tmpDir = (name: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), `zs-${name}-`)))
  afterAll(() => {
    if (process.cwd() === dir) process.chdir(tmpdir())
    rmSync(dir, { force: true, recursive: true })
  }, 120_000)
  return dir
}
