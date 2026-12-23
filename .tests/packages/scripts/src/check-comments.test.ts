import { describe, expect, test } from "bun:test"

import { commentLines } from "../../../../packages/scripts/src/check-comments"

describe("commentLines", () => {
  test("counts a line comment, a trailing one and each line of a block", () => {
    const text = ["// one", "const a = 1 // two", "/* three", "four */", "const b = 2"].join("\n")
    expect(commentLines(text)).toBe(4)
  })

  test("reads a slash inside a string, a template or an escaped regex as code", () => {
    const text = [
      'const url = "https://example.com"',
      "const t = `// not a comment ${1 + 1}`",
      "const re = /^https?:\\/\\//",
    ].join("\n")
    expect(commentLines(text)).toBe(0)
  })

  test("reads a regex literal holding two slashes and an apostrophe in JSX text as code", () => {
    expect(commentLines("const re = /[//]+/\nconst a = 1")).toBe(0)
    expect(commentLines("const b = <p>don't</p> // one")).toBe(1)
  })

  test("reads JSX in a .js file, and throws on a file that does not parse", () => {
    expect(commentLines("const b = <p>x</p>\n// one\n// two", "a.js")).toBe(2)
    expect(() => commentLines("const a = (\n// one", "a.ts")).toThrow("a.ts does not parse")
  })

  test("leaves a hashbang out, in a .js, .mjs and .ts file", () => {
    for (const path of ["a.js", "a.mjs", "a.ts"])
      expect(commentLines("#!/usr/bin/env bun\nconst a = 1", path)).toBe(0)
  })

  test("reads an empty and a comment-only JSONC file, as a file new to the base reads", () => {
    expect(commentLines("", "a.jsonc")).toBe(0)
    expect(commentLines("// one\n/* two */", "a.jsonc")).toBe(2)
  })

  test("leaves directives and a licence block out", () => {
    const text = [
      "// oxlint-disable-next-line no-control-regex",
      "// @ts-expect-error: the fixture is wrong on purpose",
      '/// <reference types="bun" />',
      "/*",
      "Apache License",
      "*/",
      "// a plain comment",
    ].join("\n")
    expect(commentLines(text)).toBe(1)
  })

  test("leaves sort-check's KEEP ORDER: marker out, in TS and in JSX, and counts a lowercase one", () => {
    expect(commentLines("// KEEP ORDER: by rank\nconst a = 1\n{/* KEEP ORDER: as named */}")).toBe(
      0,
    )
    expect(commentLines("// keep order: by rank")).toBe(1)
  })

  test("keeps an uppercase WHY: marker and counts a lowercase why:", () => {
    expect(commentLines("// WHY: the API sends dates as strings")).toBe(0)
    expect(commentLines("// why: the API sends dates as strings")).toBe(1)
  })

  test("leaves out a one-line WHY: marker, in a line comment, after code and in JSX", () => {
    const text = [
      "// WHY: the API sends dates as strings",
      "const a = 1 // WHY: zero breaks the retry",
      "const b = <div>{/* WHY: the label is read aloud */}</div>",
    ].join("\n")
    expect(commentLines(text)).toBe(0)
  })

  test("counts a WHY: marker's second line, a two-line block and any other spelling", () => {
    const text = [
      "// WHY: the first line is free",
      "// but this second line counts",
      "/* WHY: a block",
      "on two lines */",
      "// Why: capitalised",
      "//WHY: no space",
      "// WHY:",
      "/* WHY: */",
      "{/* WHY: */}",
      "//  WHY: two spaces",
      "//\tWHY: a tab",
    ].join("\n")
    expect(commentLines(text)).toBe(10)
  })

  test("leaves out a one-line KEEP ORDER: marker with its reason, in a line comment, after code and in JSX", () => {
    const text = [
      "// KEEP ORDER: roles by rank",
      "const a = [2, 1] // KEEP ORDER: newest first",
      "const b = <div>{/* KEEP ORDER: as the copy names them */}</div>",
    ].join("\n")
    expect(commentLines(text)).toBe(0)
  })

  test("counts a bare KEEP ORDER: marker, a two-line block and any other spelling, as WHY: does", () => {
    const text = [
      "// KEEP ORDER:",
      "{/* KEEP ORDER: */}",
      "/* KEEP ORDER: a block",
      "on two lines */",
      "//KEEP ORDER: no space",
      "//  KEEP ORDER: two spaces",
      "//\tKEEP ORDER: a tab",
      "// KEEP ORDER:no space after the colon",
      "{/* WHY:no space after the colon */}",
    ].join("\n")
    expect(commentLines(text)).toBe(9)
  })

  test("leaves out a tool directive's block on several lines", () => {
    expect(commentLines("/* eslint-disable\n  no-console */\nconst a = 1")).toBe(0)
  })
})
