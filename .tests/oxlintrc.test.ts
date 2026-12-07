import { expect, test } from "bun:test"
import { join } from "node:path"

const root = join(import.meta.dir, "..")

// WHY: func-style "expression" never flags a default-exported declaration, so this holds the `const Page = () => ...` plus `export default Page` shape.
test("no file default-exports a function declaration", async () => {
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
