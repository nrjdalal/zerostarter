import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { parse, source } from "../packages/scripts/src/shadcn-conform"
import type { Node } from "../packages/scripts/src/shadcn-conform"

const root = join(import.meta.dir, "..")

const bare = (node: Node | undefined): Node | undefined =>
  node?.type === "ParenthesizedExpression" ? bare(node.expression) : node

// WHY: Bun applies a mock.module to every test file in the run, so a mock that leaves out a real export breaks an unrelated test, and only in CI's file order; a spread of the real module keeps every export, whatever a later file imports.
const mocks = async () => {
  const found: { file: string; line: number; spreads: boolean }[] = []
  const tracked = Bun.spawnSync(["git", "ls-files", "-z", "*.test.ts", "*.test.tsx"], { cwd: root })
    .stdout.toString()
    .split("\0")
    .filter((file) => file.startsWith(".tests/"))
  for (const file of tracked) {
    const text = await Bun.file(join(root, file)).text()
    if (!text.includes("mock.module")) continue
    const tree = parse(file, text)
    for (const call of tree.nodes) {
      if (call.type !== "CallExpression" || source(tree, call.callee) !== "mock.module") continue
      const factory = call.arguments[1]
      const body = bare(factory?.body)
      const returned =
        body?.type === "BlockStatement"
          ? bare(body.body.findLast((s: Node) => s.type === "ReturnStatement")?.argument)
          : body
      found.push({
        file,
        line: text.slice(0, call.start).split("\n").length,
        spreads:
          returned?.type === "ObjectExpression" &&
          returned.properties.some((p: Node) => p.type === "SpreadElement"),
      })
    }
  }
  return found
}

describe("mock.module", () => {
  test("finds the mocks it checks", async () => {
    expect((await mocks()).length).toBeGreaterThan(0)
  })

  test("every mock returns an object that spreads the real module", async () => {
    expect(
      (await mocks()).filter((mock) => !mock.spreads).map((mock) => `${mock.file}:${mock.line}`),
    ).toEqual([])
  })
})
