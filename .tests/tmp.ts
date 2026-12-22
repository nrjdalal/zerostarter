import { afterAll } from "bun:test"
import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

export const tmpDir = (name: string) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), `zs-${name}-`)))
  afterAll(() => rmSync(dir, { force: true, recursive: true }))
  return dir
}
