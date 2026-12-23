import { describe, expect, test } from "bun:test"

import {
  checkCode,
  checkJson,
  fixCode,
  fixJson,
  miscased,
  reasonless,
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

  test("names a list by a quoted or computed key, and leaves an argv passed to an optional call", () => {
    const text =
      'const o = { "x-y": ["d", "c"], [k]: ["f", "e"] }\nrun?.("git", ["status", "--porcelain"])\n'
    expect(checkCode("a.ts", text).map((f) => f.anchor)).toEqual(["o.x-y", "o.[k]"])
  })

  test("names a computed key by its whole brackets, past a bracket inside a comment", () => {
    const text = 'const o = { [k /* ] */]: ["b", "a"] }\n'
    expect(checkCode("a.ts", text).map((f) => f.anchor)).toEqual(["o.[k /* ] */]"])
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

  test("keeps the fix of a list nested in a template when the outer list moves", () => {
    expect(fixCode("d.ts", 'const x = [`z${["b", "a"].join()}`, "c"]\n', none)).toBe(
      'const x = ["c", `z${["a", "b"].join()}`]\n',
    )
  })

  test("sorts a list of templates by their text after the lists inside them are fixed", () => {
    const text = 'const x = [`a${["c", "b"]}`, `a${["b", "d"]}`]\n'
    const fixed = fixCode("d.ts", text, none)
    expect(fixed).toBe('const x = [`a${["b", "c"]}`, `a${["b", "d"]}`]\n')
    expect(checkCode("d.ts", fixed)).toEqual([])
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

describe("KEEP ORDER marker", () => {
  test("excludes the list or object right below it, in TS and in JSONC", () => {
    expect(checkCode("a.ts", '// KEEP ORDER: by rank\nconst a = ["b", "a"] as const\n')).toEqual([])
    expect(checkCode("a.ts", '// KEEP ORDER: by rank\nexport const a = ["b", "a"]\n')).toEqual([])
    expect(
      checkCode("a.ts", 'const p = {\n  // KEEP ORDER: tried in turn\n  paths: ["b", "a"],\n}\n'),
    ).toEqual([])
    expect(
      checkCode(
        "a.tsx",
        'const A = () => (\n  <p>\n    {/* KEEP ORDER: as the copy names them */}\n    {["b", "a"].map(String)}\n  </p>\n)\n',
      ),
    ).toEqual([])
    expect(
      checkJson("a.jsonc", '{\n  // KEEP ORDER: by category\n  "list": ["b", "a"]\n}\n'),
    ).toEqual([])
  })

  test("finds the marker by newlines alone, past a line separator inside a string", () => {
    const text =
      'const s = "a\u2028b"\n// KEEP ORDER: by rank\nconst x = ["b", "a"]\nconst y = ["d", "c"]\n'
    expect(checkCode("a.ts", text).map((f) => [f.anchor, f.line])).toEqual([["y", 4]])
    expect(
      checkJson("a.jsonc", '{ "a": "x\u2028y",\n  // KEEP ORDER: by rank\n  "k": ["b", "a"] }\n'),
    ).toEqual([])
  })

  test("covers one level: an excluded object's nested object and array still fail", () => {
    const text =
      '{\n  // KEEP ORDER: as the tool writes it\n  "o": { "z": { "d": 1, "c": 2 }, "a": ["y", "x"] }\n}\n'
    expect(checkJson("a.jsonc", text).map((f) => f.anchor)).toEqual(["/o/z", "/o/a"])
  })

  test("covers one level: an excluded array's objects still fail on their keys", () => {
    const text =
      '{\n  // KEEP ORDER: rows in display order\n  "rows": [{ "b": 1, "a": 2 }, { "c": 1 }]\n}\n'
    expect(checkJson("a.jsonc", text).map((f) => f.anchor)).toEqual(["/rows/0"])
  })

  test("a plain comment excludes nothing", () => {
    expect(
      checkJson("a.jsonc", '{\n  // CI variables\n  "b": 1,\n  "a": 2\n}\n').map((f) => f.anchor),
    ).toEqual(["/"])
    expect(checkCode("a.ts", '// the roles\nconst a = ["b", "a"]\n').map((f) => f.anchor)).toEqual([
      "a",
    ])
  })

  test("reads the capital form alone, and names a marker in any other case by its line", () => {
    const text =
      '// keep order: by rank\nconst a = ["b", "a"]\n// Keep Order: by rank\n// KEEP ORDER: by rank\n'
    expect(checkCode("a.ts", text).map((f) => f.anchor)).toEqual(["a"])
    expect(miscased(text)).toEqual([1, 3])
  })

  test("names each marker with no reason by its line", () => {
    expect(
      reasonless(
        '// KEEP ORDER:\nconst a = ["b", "a"]\n// KEEP ORDER: by rank\nconst b = ["d", "c"]\n{/* KEEP ORDER: */}\n',
      ),
    ).toEqual([1, 5])
  })

  test("reads the marker in the comment ratchet's shape alone, and names any other spacing by its line", () => {
    const text = [
      "//KEEP ORDER: no space",
      'const a = ["b", "a"]',
      "//  KEEP ORDER: two spaces",
      'const b = ["d", "c"]',
      "// KEEP ORDER:no space after the colon",
      'const c = ["f", "e"]',
      "{/*KEEP ORDER: tight in JSX*/}",
      "// KEEP ORDER: by rank",
      'const d = ["h", "g"]',
    ].join("\n")
    expect(checkCode("a.ts", text).map((f) => f.anchor)).toEqual(["a", "b", "c"])
    expect(miscased(text)).toEqual([1, 3, 5, 7])
    expect(reasonless(text)).toEqual([])
  })
})

describe("unknownExceptions", () => {
  test("returns each entry that matches no list out of order", () => {
    const entry = { anchor: "/", path: "a.json", reason: "kept" }
    const stale = { anchor: "/", path: "b.json", reason: "gone" }
    const findings = checkJson("a.json", '{ "b": 1, "a": 2 }')
    expect(unknownExceptions([entry, stale], findings, ["a.json", "b.json"])).toEqual([stale])
  })

  test("skips an entry for a file that is not there", () => {
    const missing = { anchor: "/", path: "packages/cli/a.json", reason: "kept" }
    const stale = { anchor: "/", path: "b.json", reason: "gone" }
    expect(unknownExceptions([missing, stale], [], ["b.json"])).toEqual([stale])
  })
})
