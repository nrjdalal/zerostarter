import { expect, test } from "bun:test"

import { root } from "../../../../root"

// The committed auth schema is what the auth CLI generates for the declared plugins and columns, byte for byte after oxlint's perfectionist/sort-objects fix and the repo formatter. Any hand edit, or a plugin change without a regeneration, fails here. The regenerator runs the CLI under Node on purpose (see packages/scripts/src/sync-auth-schema.ts), which is why this spawns it rather than importing a generator.

test("packages/db/src/schema/auth.ts is exactly what the auth CLI generates", () => {
  const result = Bun.spawnSync([process.execPath, "run", "sync:auth-schema", "--check"], {
    cwd: root,
    stderr: "pipe",
    stdout: "pipe",
  })
  const output = `${result.stdout.toString()}\n${result.stderr.toString()}`
  expect(output, output).toContain("auth schema is in sync")
  expect(result.exitCode, output).toBe(0)
})
