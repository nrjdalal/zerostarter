import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"

import { join } from "pathe"

import { root } from "../root"

const read = (file: string) => readFileSync(join(root, file), "utf8")

// WHY: CI generates ci-sample from the package template and commits none of it, so no mirror lists it.
const packages = readdirSync(join(root, "packages"))
  .filter((name) => name !== "ci-sample")
  .filter((name) => existsSync(join(root, "packages", name, "package.json")))
  .sort()
const isLibrary = (name: string) =>
  JSON.parse(read(`packages/${name}/package.json`)).private === true &&
  existsSync(join(root, "packages", name, "tsdown.config.ts"))

type Mirror = {
  file: string
  found: (text: string, name: string) => boolean
  libraryOnly?: boolean
  what: string
}

const MIRRORS: Mirror[] = [
  {
    file: "AGENTS.md",
    found: (text, name) => new RegExp(`\\b${name}\\b`).test(text.split("\n")[2] ?? ""),
    what: "the package list in the intro (line 3)",
  },
  {
    file: "README.md",
    found: (text, name) => new RegExp(`(?:^|[\\s─])${name}/\\s`, "m").test(text),
    what: "the tree",
  },
  {
    file: ".agents/skills/codebase-map/SKILL.md",
    found: (text, name) => new RegExp(`^packages/${name}/\\s`, "m").test(text),
    what: "the tree",
  },
  {
    file: "web/next/content/docs/getting-started/project-structure.mdx",
    found: (text, name) => new RegExp(`(?:^|[\\s─])${name}/\\s`, "m").test(text),
    what: "the tree",
  },
  {
    file: "web/next/content/docs/getting-started/project-structure.mdx",
    found: (text, name) => new RegExp(`^\\| \`${name}\` `, "m").test(text),
    what: "the packages table",
  },
  {
    file: "packages/config/src/site.ts",
    found: (text, name) => text.includes(`\\\`packages/${name}/\\\``),
    libraryOnly: true,
    what: "the llms-full preamble",
  },
  {
    file: "packages/scripts/src/build-sizes.ts",
    found: (text, name) => text.includes(`"@packages/${name}"`),
    libraryOnly: true,
    what: "nodeSizes",
  },
]

describe.each(packages)("packages/%s", (name) => {
  for (const mirror of MIRRORS) {
    if (mirror.libraryOnly && !isLibrary(name)) continue
    test(`is in ${mirror.what} of ${mirror.file}`, () => {
      expect(
        mirror.found(read(mirror.file), name),
        `packages/${name} is missing from ${mirror.what} of ${mirror.file}`,
      ).toBe(true)
    })
  }
})
