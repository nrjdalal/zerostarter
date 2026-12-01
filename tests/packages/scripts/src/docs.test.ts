import { afterAll, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const script = join(import.meta.dir, "../../../../packages/scripts/src/docs.ts")
const app = mkdtempSync(join(tmpdir(), "docs-app-"))
afterAll(() => rmSync(app, { force: true, recursive: true }))

test("docs.ts serves the app it runs in, the one whose folder holds docs.config.ts", async () => {
  for (const dir of ["blog", "docs"]) mkdirSync(join(app, "content", dir), { recursive: true })
  writeFileSync(
    join(app, "docs.config.ts"),
    'export default { docs: { Start: [{ "/docs": { description: "d", title: "t" } }] } }\n',
  )
  const run = Bun.spawnSync(["bun", script], { cwd: app })
  expect(run.exitCode).toBe(0)
  expect(await Bun.file(join(app, "content/docs/meta.json")).json()).toEqual({ pages: ["index"] })
  expect(await Bun.file(join(app, "content/docs/index.mdx")).text()).toContain("title: t")
})
