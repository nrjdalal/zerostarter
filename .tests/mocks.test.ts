import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { scan } from "./glob"

const ROOT = join(import.meta.dir, "..")

// WHY: Bun applies a mock.module to every test file in the run, so a mock that lacks a name a source file imports from its path breaks an unrelated test, and only in CI's file order.
const mocks = async () => {
  const found: { file: string; keys: string[] | "all"; path: string }[] = []
  for await (const file of scan("**/*.test.ts", join(ROOT, ".tests"))) {
    const text = await Bun.file(join(ROOT, ".tests", file)).text()
    for (const call of text.matchAll(/mock\.module\(\s*"([^"]+)",\s*\(\)\s*=>\s*\(\{/g)) {
      let depth = 1
      let top = ""
      for (let at = call.index + call[0].length; at < text.length && depth > 0; at++) {
        const char = text[at]!
        if ("})]".includes(char)) depth--
        if (depth === 1) top += char
        if ("{([".includes(char)) depth++
      }
      const keys = top.split(",").map((part) => /^\s*(\.\.\.|"([^"]+)"|[\w$]+)/.exec(part))
      found.push({
        file,
        keys: keys.some((key) => key?.[1] === "...")
          ? "all"
          : keys.flatMap((key) => (key ? [key[2] ?? key[1]!] : [])),
        path: call[1]!,
      })
    }
  }
  return found
}

const imported = async (path: string) => {
  const names = new Set<string>()
  const quoted = JSON.stringify(path).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
  const from = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*${quoted}`, "g")
  for (const dir of ["api/hono/src", "packages", "web/next/src"])
    for await (const file of scan("**/*.{ts,tsx}", join(ROOT, dir))) {
      if (file.includes("node_modules/")) continue
      for (const [, list] of (await Bun.file(join(ROOT, dir, file)).text()).matchAll(from))
        for (const name of list!.split(",").map((n) => n.trim()))
          if (name && !name.startsWith("type ")) names.add(name.split(/\s+as\s+/)[0]!)
    }
  return [...names].sort()
}

describe("mock.module", () => {
  test("finds the mocks it checks", async () => {
    expect((await mocks()).length).toBeGreaterThan(0)
  })

  test("every mock exports each name a source file imports from its path", async () => {
    const gaps: string[] = []
    for (const mock of await mocks()) {
      if (mock.keys === "all") continue
      for (const name of await imported(mock.path))
        if (!mock.keys.includes(name)) gaps.push(`${mock.file}: "${mock.path}" lacks ${name}`)
    }
    expect(gaps).toEqual([])
  })
})
