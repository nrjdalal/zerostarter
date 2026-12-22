import type { Template } from "../new"

export const pkg: Template = ({ camel, kebab }) => ({
  edits: [],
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
