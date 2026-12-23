import { describe, expect, test } from "bun:test"
import { rmSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import {
  baseCounts,
  commentLines,
  filesOver,
  renamedFiles,
  resolveBase,
  scanFiles,
} from "../../../../packages/scripts/src/check-comments"
import { git } from "../../../git"
import { fromRoot } from "../../../root"
import { tmpDir } from "../../../tmp"

const LEDGER = ".agents/skills/.sync.json"
const script = fromRoot("packages/scripts/src/check-comments.ts")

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

  test("leaves out a comment that a compiler or a bundler reads", () => {
    const text = [
      "const a = /* @__PURE__ */ make()",
      "const b = /* #__PURE__ */ make()",
      '/** @type {import("next").NextConfig} */',
      "/** @jsxImportSource react */",
      'import(/* webpackIgnore: true */ "./a.js")',
    ].join("\n")
    expect(commentLines(text)).toBe(0)
    expect(commentLines("/** the @type of a row */")).toBe(1)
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

describe("filesOver", () => {
  test("a file above its base count fails, a file new to the base has none allowed", () => {
    expect(filesOver({ "a.ts": 3, "b.ts": 1 }, { "a.ts": 2 })).toEqual(["a.ts", "b.ts"])
  })

  test("equal and lower counts pass", () => {
    expect(filesOver({ "a.ts": 2, "b.ts": 0 }, { "a.ts": 2, "b.ts": 5 })).toEqual([])
  })
})

describe("against a base commit", () => {
  const scratch = () => {
    const root = tmpDir("check-comments")
    git(root, "init", "-q", "-b", "canary")
    writeFileSync(join(root, "a.ts"), "// one\nconst a = 1\n")
    git(root, "add", ".")
    git(root, "commit", "-q", "-m", "base")
    return root
  }

  test("the base itself passes, since it compares with itself", async () => {
    const root = scratch()
    const base = await baseCounts(root, ["a.ts"], "canary")
    expect(base).toEqual({ "a.ts": 1 })
    expect(filesOver(await scanFiles(root, ["a.ts"]), base)).toEqual([])
  })

  test("a rise in a file and a new file with a comment fail, a fall passes", async () => {
    const root = scratch()
    writeFileSync(join(root, "a.ts"), "// one\n// two\nconst a = 1\n")
    writeFileSync(join(root, "b.ts"), "// new\n")
    const files = ["a.ts", "b.ts"]
    const base = await baseCounts(root, files, "canary")
    expect(filesOver(await scanFiles(root, files), base)).toEqual(files)
    writeFileSync(join(root, "a.ts"), "const a = 1\n")
    expect(filesOver(await scanFiles(root, ["a.ts"]), base)).toEqual([])
  })

  test("a new WHY: marker passes in a file and in a file new to the base, a new plain comment still fails", async () => {
    const root = scratch()
    writeFileSync(join(root, "a.ts"), "// one\n// WHY: the base rounds down\nconst a = 1\n")
    writeFileSync(join(root, "b.ts"), "const b = 2 // WHY: two is the floor\n")
    const files = ["a.ts", "b.ts"]
    const base = await baseCounts(root, files, "canary")
    expect(filesOver(await scanFiles(root, files), base)).toEqual([])
    writeFileSync(join(root, "a.ts"), "// one\n// two\nconst a = 1\n")
    expect(filesOver(await scanFiles(root, ["a.ts"]), base)).toEqual(["a.ts"])
  })

  test("a repo with no origin has no base, so the check skips", () => {
    expect(resolveBase(scratch())).toBeNull()
  })

  test("a file deleted from disk but still tracked is skipped", async () => {
    const root = scratch()
    writeFileSync(join(root, "b.ts"), "// two\n")
    expect(await scanFiles(root, ["a.ts", "gone.ts", "b.ts"])).toEqual({ "a.ts": 1, "b.ts": 1 })
    rmSync(join(root, "a.ts"))
    expect(await scanFiles(root, ["a.ts"])).toEqual({})
  })

  test("a renamed file is compared with its old path", async () => {
    const root = scratch()
    git(root, "mv", "a.ts", "c.ts")
    const files = ["c.ts"]
    const renames = renamedFiles(root, "canary")
    expect(renames).toEqual({ "c.ts": "a.ts" })
    const base = await baseCounts(root, files, "canary", renames)
    expect(filesOver(await scanFiles(root, files), base)).toEqual([])
  })
})

describe("the check, in a clone", () => {
  const clone = async (branch: string, files: Record<string, string>) => {
    const origin = tmpDir("check-comments-origin")
    git(origin, "init", "-q", "-b", branch)
    for (const [path, text] of Object.entries(files)) await Bun.write(join(origin, path), text)
    git(origin, "add", ".")
    git(origin, "commit", "-q", "-m", "base")
    const root = join(tmpDir("check-comments-clone"), "app")
    git(origin, "clone", "-q", origin, root)
    return root
  }
  const ledger = (hash: string) =>
    `{\n  "dev": { "ref": "main", "upstream": "${hash}", "written": "${hash}" }\n}\n`
  const check = (root: string) => {
    git(root, "add", ".")
    const run = Bun.spawnSync([process.execPath, script], { cwd: root })
    return { code: run.exitCode, out: `${run.stdout}${run.stderr}` }
  }

  test("names the line of each new comment and what to do with it, and leaves the old ones alone", async () => {
    const root = await clone("canary", { "a.ts": "// old\nconst a = 1\n" })
    expect(check(root)).toEqual({ code: 0, out: "" })
    await Bun.write(join(root, "a.ts"), "// new\n// old\nconst a = 1 // new\n")
    const fix = "is a new comment. Delete it, or mark it `// WHY: <fact>` when no name can say it."
    expect(check(root)).toEqual({ code: 1, out: `a.ts:1 ${fix}\na.ts:3 ${fix}\n` })
    await Bun.write(join(root, "a.ts"), "// WHY: a rate limit\n// old\nconst a = 1\n")
    expect(check(root)).toEqual({ code: 0, out: "" })
  })

  test("a change that takes a sync passes with the comments the sync brings, and the next change is held again", async () => {
    const root = await clone("canary", { "a.ts": "// old\n", [LEDGER]: ledger("0123456789ab") })
    await Bun.write(join(root, LEDGER), ledger("ba9876543210"))
    await Bun.write(join(root, "b.ts"), "// from the starter\n")
    expect(check(root)).toEqual({
      code: 0,
      out: `check-comments: skipped, since this change takes a sync (new hashes in ${LEDGER})\n`,
    })
    git(root, "commit", "-q", "-m", "chore: sync")
    git(root, "update-ref", "refs/remotes/origin/canary", "HEAD")
    expect(check(root)).toEqual({ code: 0, out: "" })
    await Bun.write(join(root, "b.ts"), "// from the starter\n// mine\n")
    expect(check(root).out).toStartWith("b.ts:2 is a new comment")
  })

  test("a sync record that is deleted, emptied or formatted by hand does not skip the check", async () => {
    const root = await clone("canary", { "a.ts": "// old\n", [LEDGER]: ledger("0123456789ab") })
    await Bun.write(join(root, "a.ts"), "// old\n// new\n")
    for (const text of [JSON.stringify(JSON.parse(ledger("0123456789ab"))), "{}\n", null]) {
      if (text === null) rmSync(join(root, LEDGER))
      else await Bun.write(join(root, LEDGER), text)
      expect(check(root).out).toStartWith("a.ts:2 is a new comment")
    }
  })

  test("a project with no canary branch compares with the default branch of its origin", async () => {
    const root = await clone("trunk", { "a.ts": "// old\n" })
    git(root, "remote", "set-head", "origin", "--delete")
    expect(check(root)).toEqual({ code: 0, out: "" })
    await Bun.write(join(root, "a.ts"), "// old\n// new\n")
    expect(check(root).out).toStartWith("a.ts:2 is a new comment")
  })
})
