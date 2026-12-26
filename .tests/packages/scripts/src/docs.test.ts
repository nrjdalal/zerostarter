import { expect, test } from "bun:test"
import { cpSync, symlinkSync } from "node:fs"

import { join } from "pathe"

import { fromRoot } from "../../../root"
import { tmpDir } from "../../../tmp"

test("docs.ts type-checks beside a small docs.config.ts with two pages in each collection", async () => {
  const dir = tmpDir("docs")
  for (const file of [
    "packages/scripts/src/docs.ts",
    "packages/scripts/tsconfig.json",
    "web/next/src/lib/blog-policy.ts",
    "web/next/src/lib/docs.ts",
    "web/next/src/lib/nav.ts",
  ]) {
    cpSync(fromRoot(file), join(dir, file))
  }
  for (const folder of ["packages/scripts/node_modules", "web/next/node_modules"]) {
    symlinkSync(fromRoot(folder), join(dir, folder))
  }
  await Bun.write(
    join(dir, "web/next/docs.config.ts"),
    `import type { DocsConfig } from "./src/lib/docs"

export default {
  console: { Start: [{ "/console/docs": { title: "A" } }, { "/console/docs/b": { title: "B" } }] },
  docs: { Start: [{ "/docs": { title: "A" } }, { "/docs/b": { title: "B" } }] },
} satisfies DocsConfig
`,
  )
  const { exitCode, stderr, stdout } = Bun.spawnSync([process.execPath, "check"], {
    cwd: join(dir, "packages/scripts"),
  })
  expect({ exitCode, printed: exitCode ? `${stdout}${stderr}` : "" }).toEqual({
    exitCode: 0,
    printed: "",
  })
})
