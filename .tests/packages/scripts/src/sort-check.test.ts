import { describe, expect, test } from "bun:test"

import {
  checkCode,
  checkJson,
  fixCode,
  fixJson,
  scanned,
  unknownExceptions,
} from "../../../../packages/scripts/src/sort-check"

const none = () => false

describe("scanned", () => {
  test("reads JSON and TS, and skips package.json, .d.ts, tests and drizzle's meta", () => {
    expect(
      ["turbo.json", ".oxlintrc.jsonc", "api/hono/src/index.ts", "web/next/src/app/page.tsx"].every(
        scanned,
      ),
    ).toBe(true)
    expect(
      [
        "package.json",
        "web/next/package.json",
        "web/next/next-env.d.ts",
        ".tests/a.test.ts",
        "packages/db/drizzle/meta/_journal.json",
        "README.md",
      ].some(scanned),
    ).toBe(false)
  })
})

describe("checkJson", () => {
  test("names each object and string array out of order by its JSON pointer", () => {
    const found = checkJson("a.json", '{ "b": 1, "a": { "y": ["z", "x"], "list": [2, 1] } }')
    expect(found.map((f) => [f.anchor, f.want])).toEqual([
      ["/", ["a", "b"]],
      ["/a", ["list", "y"]],
      ["/a/y", ["x", "z"]],
    ])
  })

  test("passes a file already in order, and compares numbers and case as a reader does", () => {
    expect(checkJson("a.json", '{ "$schema": "", "a2": ["a10", "B"], "a10": 1, "B": 2 }')).toEqual(
      [],
    )
  })

  test("marks a file with comments as one to sort by hand", () => {
    expect(checkJson("a.jsonc", '{\n  // note\n  "b": 1,\n  "a": 2\n}')[0]?.fixable).toBe(false)
    expect(checkJson("a.jsonc", '{ "b": 1, // note\n  "a": "http://x" }')[0]?.fixable).toBe(false)
    expect(checkJson("a.json", '{ "b": "http://x", "a": "/*" }')[0]?.fixable).toBe(true)
  })
})

describe("fixJson", () => {
  test("sorts keys and string arrays, and keeps each excepted list as written", () => {
    const fixed = fixJson(
      '{ "b": ["y", "x"], "a": { "d": 1, "c": 2 } }',
      (anchor) => anchor === "/a",
    )
    expect(fixed).toBe(
      '{\n  "a": {\n    "d": 1,\n    "c": 2\n  },\n  "b": [\n    "x",\n    "y"\n  ]\n}\n',
    )
  })
})

describe("checkCode", () => {
  test("names a string array out of order by its variable and property path", () => {
    const found = checkCode(
      "a.ts",
      'const policy = { headers: ["b", "a"] }\nexport const set = new Set(["d", "c"])',
    )
    expect(found.map((f) => [f.anchor, f.line, f.want])).toEqual([
      ["policy.headers", 1, ["a", "b"]],
      ["set", 2, ["c", "d"]],
    ])
  })

  test("leaves an argv passed to a call, and still checks z.enum", () => {
    const text = 'run("git", ["status", "--porcelain"])\nconst env = z.enum(["test", "local"])'
    expect(checkCode("a.ts", text).map((f) => f.anchor)).toEqual(["env"])
  })

  test("names an unnamed list by its function, and skips a list holding anything but strings", () => {
    expect(
      checkCode("a.tsx", 'function Home() { return ["b", "a"].map(String) }').map((f) => f.anchor),
    ).toEqual(["Home"])
    expect(checkCode("a.ts", 'const mixed = ["b", a, "a"]')).toEqual([])
  })
})

describe("fixCode", () => {
  test("sorts each list in place, a template included, and keeps an excepted one", () => {
    const text = 'const a = ["b", `a${x}`]\nconst kept = ["d", "c"]\n'
    expect(fixCode("b.ts", text, (anchor) => anchor === "kept")).toBe(
      'const a = [`a${x}`, "b"]\nconst kept = ["d", "c"]\n',
    )
  })

  test("leaves a list with comments for a hand sort", () => {
    const text = 'const a = [\n  // last\n  "b",\n  "a",\n]\n'
    expect(checkCode("c.ts", text)[0]?.fixable).toBe(false)
    expect(fixCode("c.ts", text, none)).toBe(text)
    expect(
      checkCode("c.ts", 'const a = [\n  "c", // about c\n  "b",\n  "a",\n]\n')[0]?.fixable,
    ).toBe(false)
    expect(checkCode("c.ts", 'const a = ["https://b", "http://a"]\n')[0]?.fixable).toBe(true)
  })
})

describe("unknownExceptions", () => {
  test("returns each entry that matches no list out of order", () => {
    const entry = { anchor: "/", path: "a.json", reason: "kept" }
    const stale = { anchor: "/", path: "b.json", reason: "gone" }
    expect(unknownExceptions([entry, stale], checkJson("a.json", '{ "b": 1, "a": 2 }'))).toEqual([
      stale,
    ])
  })

  test("in a fork, skips an entry for a file the fork does not have", () => {
    const missing = { anchor: "/", path: "packages/cli/a.json", reason: "kept" }
    const stale = { anchor: "/", path: "b.json", reason: "gone" }
    expect(unknownExceptions([missing, stale], [], ["b.json"])).toEqual([stale])
  })
})
