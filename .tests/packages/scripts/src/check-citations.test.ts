import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { citationsIn, scanFiles } from "../../../../packages/scripts/src/check-citations"

const root = join(import.meta.dir, "../../../..")
const script = join(root, "packages/scripts/src/check-citations.ts")

const tracked = (dir: string) =>
  new TextDecoder()
    .decode(Bun.spawnSync(["git", "-C", dir, "ls-files"]).stdout)
    .split("\n")
    .filter(Boolean)

describe("citationsIn", () => {
  test("finds a citation in a line comment, a block comment, a JSONC comment and Markdown prose", () => {
    expect(citationsIn("a.ts", "const a = 1\n// fixed in #12\n/* see (#34, #56) */")).toEqual([
      { citation: "#12", line: 2, path: "a.ts" },
      { citation: "#34", line: 3, path: "a.ts" },
      { citation: "#56", line: 3, path: "a.ts" },
    ])
    expect(citationsIn("a.jsonc", '{\n  // PR #7\n  "a": 1\n}')).toEqual([
      { citation: "#7", line: 2, path: "a.jsonc" },
    ])
    expect(citationsIn("a.md", "# Title\n\nAs #796 did.")).toEqual([
      { citation: "#796", line: 3, path: "a.md" },
    ])
  })

  test("finds a WHY: marker's citation and another repo's citation whole", () => {
    expect(citationsIn("a.tsx", "// WHY: a Bun bug (oven-sh/bun#49600)")).toEqual([
      { citation: "oven-sh/bun#49600", line: 1, path: "a.tsx" },
    ])
  })

  test("finds a number written right after a word", () => {
    expect(citationsIn("a.ts", "// PR#5 and Issue#24")).toEqual([
      { citation: "#5", line: 1, path: "a.ts" },
      { citation: "#24", line: 1, path: "a.ts" },
    ])
  })

  test("reads a colour, an entity, a hex word, an anchor, a string and a code span as no citation", () => {
    const code = [
      'const a = { color: "#000", fill: "#101216" }',
      'const b = "Closes #12" // a &#42; and #3b82f6',
    ].join("\n")
    expect(citationsIn("a.ts", code)).toEqual([])
    const prose = [
      "Never `bg-[#111]`, see [the step](#2-run).",
      "",
      "```css",
      "color: #000;",
      "```",
    ].join("\n")
    expect(citationsIn("a.mdx", prose)).toEqual([])
  })

  test("reads a regex literal holding a hash number, and an apostrophe in JSX text, as code", () => {
    expect(citationsIn("a.ts", "const re = /[//]#12/\n// fixed in #3")).toEqual([
      { citation: "#3", line: 2, path: "a.ts" },
    ])
    expect(citationsIn("a.tsx", "const b = <p>don't</p> // fixed in #4")).toEqual([
      { citation: "#4", line: 1, path: "a.tsx" },
    ])
  })

  test("reads JSX in a .js file, and a JSONC file ending in a comment with no last newline", () => {
    expect(citationsIn("a.js", "const b = <p>x</p>\n// see #9")).toEqual([
      { citation: "#9", line: 2, path: "a.js" },
    ])
    expect(citationsIn("a.jsonc", '{ "a": 1 }\n// PR #7')).toEqual([
      { citation: "#7", line: 2, path: "a.jsonc" },
    ])
  })

  test("finds a citation in a CSS comment and in each kind of hash comment", () => {
    expect(citationsIn("a.css", "a { color: #000 }\n/* see #12 */")).toEqual([
      { citation: "#12", line: 2, path: "a.css" },
    ])
    for (const path of [
      ".env.example",
      ".github/workflows/a.yml",
      ".gitignore",
      "a.sh",
      "a.toml",
      "a.yaml",
      "web/next/Dockerfile",
    ]) {
      expect(citationsIn(path, "a: 1\n# fixed in #45\nb: 2 # see #6")).toEqual([
        { citation: "#45", line: 2, path },
        { citation: "#6", line: 3, path },
      ])
    }
  })

  test("reads a hash comment only where a line or a space opens it", () => {
    expect(citationsIn("a.yml", 'color: "#000"\nrun: echo "$#12"')).toEqual([])
  })

  test("reads no other file type", () => {
    expect(citationsIn("a.tape", "# see #12")).toEqual([])
    expect(citationsIn("a.svg", "<!-- #12 -->")).toEqual([])
  })
})

describe("the check", () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
  })

  test("fails on a committed citation and names its line, while the notes and the changelog keep theirs", () => {
    const dir = mkdtempSync(join(tmpdir(), "check-citations-"))
    dirs.push(dir)
    const git = (...args: string[]) => Bun.spawnSync(["git", "-C", dir, ...args])
    git("init", "-q", "-b", "canary")
    mkdirSync(join(dir, ".github/notes"), { recursive: true })
    writeFileSync(join(dir, "a.ts"), "const a = 1\n// fixed in (#12)\n")
    writeFileSync(join(dir, ".github/notes/a.md"), "Shipped in #12.\n")
    writeFileSync(join(dir, "CHANGELOG.md"), "- a fix (#12)\n")
    git("add", ".")
    git("-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "a")
    const run = Bun.spawnSync(["bun", script], { cwd: dir })
    expect(run.exitCode).toBe(1)
    expect(new TextDecoder().decode(run.stderr).trim().split("\n")).toEqual([
      "a.ts:2: #12, state the fact itself, or keep its history in .github/notes/",
    ])
  })

  test("today's tree holds no citation, though it holds colours, entities and fixtures", async () => {
    const raw = Bun.spawnSync(["git", "-C", root, "grep", "-lE", "#[0-9]"]).stdout
    expect(new TextDecoder().decode(raw)).toContain("web/next/src/app/shadcn.css")
    expect(await scanFiles(root, tracked(root))).toEqual([])
  })
})
