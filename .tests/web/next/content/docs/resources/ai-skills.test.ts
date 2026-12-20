import { expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"

import { join } from "pathe"

const root = join(import.meta.dir, "../../../../../..")

test("the catalog in ai-skills.mdx lists each skill folder, and only those", () => {
  const rows = new Set(
    [
      ...readFileSync(join(root, "web/next/content/docs/resources/ai-skills.mdx"), "utf8").matchAll(
        /^\| [A-Za-z]+\s+\| `([^`]+)`/gm,
      ),
    ].map((match) => match[1]!),
  )
  const folders = new Set(
    readdirSync(join(root, ".agents/skills")).filter((name) =>
      existsSync(join(root, ".agents/skills", name, "SKILL.md")),
    ),
  )
  const missing = [...folders].filter((name) => !rows.has(name)).sort()
  const orphaned = [...rows].filter((name) => !folders.has(name)).sort()
  expect({
    "catalog rows with no skill folder": orphaned,
    "skills with no row in the catalog of ai-skills.mdx": missing,
  }).toEqual({
    "catalog rows with no skill folder": [],
    "skills with no row in the catalog of ai-skills.mdx": [],
  })
})
