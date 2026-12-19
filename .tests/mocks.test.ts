import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { parse, source } from "../packages/scripts/src/shadcn-conform"
import type { Node } from "../packages/scripts/src/shadcn-conform"

const root = join(import.meta.dir, "..")

const bare = (node: Node | undefined): Node | undefined =>
  node?.type === "ParenthesizedExpression" ? bare(node.expression) : node

const FUNCTIONS = new Set(["ArrowFunctionExpression", "FunctionDeclaration", "FunctionExpression"])

const spreadsReal = (node: Node | undefined) =>
  node?.type === "ObjectExpression" && node.properties.some((p: Node) => p.type === "SpreadElement")

// WHY: Bun applies a mock.module to every test file in the run, so a mock that leaves out a real export breaks an unrelated test, and only in CI's file order; a spread of the real module keeps every export, whatever a later file imports.
const judge = (file: string, text: string) => {
  const tree = parse(file, text)
  const owner = (node: Node) => {
    let at = tree.parent.get(node)
    while (at && !FUNCTIONS.has(at.type)) at = tree.parent.get(at)
    return at
  }
  // WHY: a block body passes only when it ends in a return and every return it owns, a nested function's left out, spreads.
  const spreadsEveryReturn = (factory: Node | undefined) => {
    if (!factory || !FUNCTIONS.has(factory.type)) return false
    const body = bare(factory.body)
    if (body?.type !== "BlockStatement") return spreadsReal(body)
    const returns = tree.nodes.filter((n) => n.type === "ReturnStatement" && owner(n) === factory)
    return (
      body.body.at(-1)?.type === "ReturnStatement" &&
      returns.every((r) => spreadsReal(bare(r.argument)))
    )
  }
  return tree.nodes.flatMap((call) =>
    call.type === "CallExpression" && source(tree, call.callee) === "mock.module"
      ? [
          {
            line: text.slice(0, call.start).split("\n").length,
            spreads: spreadsEveryReturn(call.arguments[1]),
          },
        ]
      : [],
  )
}

const mocks = async () => {
  const found: { file: string; line: number; spreads: boolean }[] = []
  const tracked = Bun.spawnSync(["git", "ls-files", "-z", "*.test.ts", "*.test.tsx"], { cwd: root })
    .stdout.toString()
    .split("\0")
    .filter((file) => file.startsWith(".tests/"))
  for (const file of tracked) {
    const text = await Bun.file(join(root, file)).text()
    if (text.includes("mock.module")) found.push(...judge(file, text).map((m) => ({ file, ...m })))
  }
  return found
}

const spreads = (factory: string) => judge("x.ts", `mock.module("p", ${factory})`)[0]?.spreads

describe("mock.module", () => {
  test("finds the mocks it checks", async () => {
    expect((await mocks()).length).toBeGreaterThan(0)
  })

  test("every mock returns an object that spreads the real module", async () => {
    expect(
      (await mocks()).filter((mock) => !mock.spreads).map((mock) => `${mock.file}:${mock.line}`),
    ).toEqual([])
  })

  test("passes a factory only when every path it returns by spreads the real module", () => {
    for (const factory of [
      "() => ({ ...real, a })",
      "async () => ({ ...real })",
      "() => { return { ...real } }",
      "function () { return { ...real } }",
      "() => { if (ci) return { ...real }; return { ...real, a } }",
      "() => { const f = () => { return { a } }; return { ...real, f } }",
    ])
      expect(spreads(factory), factory).toBe(true)
    for (const factory of [
      "() => ({ a })",
      "async () => ({ a })",
      "() => ({ a: { ...real } })",
      "() => { return { a } }",
      "() => { if (ci) return { apiClient: fake }; return { ...client, apiClient: fake } }",
      "() => { if (ci) return { ...real } }",
      "factory",
    ])
      expect(spreads(factory), factory).toBe(false)
  })
})
