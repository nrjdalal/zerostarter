import { expect, test } from "bun:test"
import { join } from "node:path"

const root = join(import.meta.dir, "..")

// WHY: `bun run test` runs `./.tests` alone, so a test file anywhere else, such as one a branch from before the move added under tests/, never runs and never fails.
test("every tracked test file sits under .tests/, the folder bun run test runs", () => {
  const tracked = Bun.spawnSync(["git", "ls-files", "-z", "*.test.ts", "*.test.tsx"], { cwd: root })
    .stdout.toString()
    .split("\0")
    .filter(Boolean)
  expect(tracked.length).toBeGreaterThan(0)
  expect(tracked.filter((file) => !file.startsWith(".tests/"))).toEqual([])
})
