import type { Template } from "../new"

const TICK = "\\`"

// WHY: each edit adds the package to one place the starter's .tests/packages/mirrors.test.ts requires, with a plain description to replace.
export const pkg: Template = ({ camel, kebab }) => ({
  edits: [
    {
      item: kebab,
      path: "AGENTS.md",
      pattern: /[\w-]+(?=(?:, [\w-]+)*\), with build-only tooling)/g,
      separator: ", ",
      skippable: true,
    },
    {
      item: `    ├── ${kebab}/ # A package to fill in`,
      path: "README.md",
      pattern: /^ {4}├── [\w-]+\/.*$/gm,
      separator: "\n",
      skippable: true,
    },
    {
      item: `packages/${kebab}/ # a package to fill in`,
      path: ".agents/skills/codebase-map/SKILL.md",
      pattern: /^packages\/[\w-]+\/ .*$/gm,
      separator: "\n",
      skippable: true,
    },
    {
      item: `│  ├─ ${kebab}/ # a package to fill in`,
      path: "web/next/content/docs/getting-started/project-structure.mdx",
      pattern: /^│ {2}├─ [\w-]+\/ .*$/gm,
      separator: "\n",
      skippable: true,
    },
    {
      item: `| \`${kebab}\` | A package to fill in |`,
      path: "web/next/content/docs/getting-started/project-structure.mdx",
      pattern: /^\| `[\w-]+` .*$/gm,
      separator: "\n",
      skippable: true,
    },
    {
      item: `- ${TICK}packages/${kebab}/${TICK} - a package to fill in.`,
      path: "packages/config/src/site.ts",
      pattern: /^- \\`packages\/[\w-]+\/\\` - .*$/gm,
      separator: "\n",
      skippable: true,
    },
    {
      item: `  "@packages/${kebab}": await dirSize("packages/${kebab}/dist", "*.d.mts"),`,
      path: "packages/scripts/src/build-sizes.ts",
      pattern: /^ {2}"@packages\/[\w-]+": .*,$/gm,
      separator: "\n",
      skippable: true,
    },
  ],
  files: [
    {
      path: `packages/${kebab}/package.json`,
      text: `{
  "name": "@packages/${kebab}",
  "version": "0.0.0",
  "private": true,
  "files": ["dist"],
  "type": "module",
  "exports": {
    ".": { "types": "./dist/index.d.mts", "default": "./dist/index.mjs" }
  },
  "scripts": { "build": "tsdown" },
  "devDependencies": { "@packages/tooling": "workspace:*", "tsdown": "catalog:" }
}
`,
    },
    {
      path: `packages/${kebab}/tsdown.config.ts`,
      text: `import { definePackageConfig } from "@packages/tooling/tsdown"

export default definePackageConfig({ entry: ["src/index.ts"] })
`,
    },
    {
      path: `packages/${kebab}/src/index.ts`,
      text: `export const ${camel} = (): string => "${kebab}"
`,
    },
    {
      path: `.tests/packages/${kebab}/src/index.test.ts`,
      text: `import { expect, test } from "bun:test"

import { ${camel} } from "../../../../packages/${kebab}/src/index"

test("${camel} returns the package name", () => {
  expect(${camel}()).toBe("${kebab}")
})
`,
    },
  ],
})
