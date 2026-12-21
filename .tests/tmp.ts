import { afterAll } from "bun:test"
import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

const dirs: string[] = []

// WHY: a hook registered while this module loads binds to the test file that imports it, and runs before that file's own hooks.
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

export const tmpDir = (name: string) => {
  const dir = mkdtempSync(join(tmpdir(), `zs-${name}-`))
  dirs.push(dir)
  return realpathSync(dir)
}
