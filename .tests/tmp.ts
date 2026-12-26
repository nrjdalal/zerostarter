import { afterAll } from "bun:test"
import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

export const tmpDir = (name: string) => {
  // WHY: Windows can give a short name such as RUNNER~1, and only the native call turns it into the long one that tools use
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), `zs-${name}-`)))
  afterAll(() => {
    if (process.cwd() === dir) process.chdir(tmpdir())
    rmSync(dir, { force: true, recursive: true })
  }, 120_000)
  return dir
}
