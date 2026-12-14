import { expect, test } from "bun:test"

import { Glob } from "bun"
import { basename, join } from "pathe"

import { parse } from "../../../../../packages/scripts/src/shadcn-conform"

const ROOT = join(import.meta.dir, "../../../../../web/next/src/components")

const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase()

const valueExports = (path: string, text: string) => {
  const names: string[] = []
  for (const node of parse(path, text).program.body) {
    if (node.type !== "ExportNamedDeclaration" || node.exportKind === "type") continue
    const declaration = node.declaration
    if (declaration?.type === "VariableDeclaration")
      for (const declarator of declaration.declarations)
        if (declarator.id.type === "Identifier") names.push(declarator.id.name)
    if (
      (declaration?.type === "FunctionDeclaration" || declaration?.type === "ClassDeclaration") &&
      declaration.id
    )
      names.push(declaration.id.name)
    for (const specifier of node.specifiers)
      if (specifier.exportKind !== "type" && specifier.exported.type === "Identifier")
        names.push(specifier.exported.name)
  }
  return names
}

test("kebab splits camel case and acronyms the way a file name does", () => {
  expect(kebab("DevTools")).toBe("dev-tools")
  expect(kebab("BlogPostList")).toBe("blog-post-list")
  expect(kebab("useIsMobile")).toBe("use-is-mobile")
  expect(kebab("OAuthButton")).toBe("o-auth-button")
})

test("a component file with one export is named for that export", async () => {
  const mismatched: string[] = []
  let single = 0
  for await (const file of new Glob("**/*.{ts,tsx}").scan(ROOT)) {
    const names = valueExports(file, await Bun.file(join(ROOT, file)).text())
    if (names.length !== 1) continue
    single++
    const [name] = names
    if (kebab(name!) !== basename(file).replace(/\.tsx?$/, ""))
      mismatched.push(`${file} exports ${name}`)
  }
  expect(single).toBeGreaterThan(20)
  expect(mismatched).toEqual([])
})
