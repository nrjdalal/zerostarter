import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"

import { join } from "pathe"

import { lf, replaceRegion } from "../../../../../packages/scripts/src/lib/generated"

const root = join(import.meta.dir, "../../../../..")
const generated = join(root, "packages/scripts/src/lib/generated.ts")
const dirs: string[] = []

afterAll(() => {
  for (const dir of dirs) rmSync(dir, { force: true, recursive: true })
})

// WHY: runs syncFiles on one target in a scratch folder as a subprocess, the way the sync scripts run it.
const run = async (have: string | undefined, want: string, ...args: string[]) => {
  const dir = mkdtempSync(join(tmpdir(), "generated-"))
  dirs.push(dir)
  const target = join(dir, "out.txt")
  if (have !== undefined) await Bun.write(target, have)
  const driver = join(dir, "driver.ts")
  await Bun.write(
    driver,
    `import { syncFiles } from ${JSON.stringify(generated)}\nawait syncFiles([{ path: ${JSON.stringify(target)}, want: ${JSON.stringify(want)} }], { fix: "bun run sync:demo" })\n`,
  )
  const out = Bun.spawnSync(["bun", driver, ...args], { stderr: "pipe", stdout: "pipe" })
  const file = Bun.file(target)
  return {
    code: out.exitCode,
    stderr: out.stderr.toString(),
    target,
    written: (await file.exists()) ? await file.text() : undefined,
  }
}

describe("lf", () => {
  test("turns CRLF into LF and leaves LF text alone", () => {
    expect(lf("a\r\nb\r\n")).toBe("a\nb\n")
    expect(lf("a\nb\n")).toBe("a\nb\n")
  })
})

describe("syncFiles", () => {
  test("a clean target exits 0 and writes nothing", async () => {
    expect(await run("x\n", "x\n")).toMatchObject({ code: 0, written: "x\n" })
    expect(await run("x\n", "x\n", "--check")).toMatchObject({ code: 0, stderr: "" })
  })

  test("a CRLF copy of the right content is not drift and stays as it is", async () => {
    expect(await run("x\r\ny\r\n", "x\ny\n", "--check")).toMatchObject({ code: 0 })
    expect(await run("x\r\ny\r\n", "x\ny\n")).toMatchObject({ code: 0, written: "x\r\ny\r\n" })
  })

  test("--check on a drifted target exits 1, names the path and the fix, and writes nothing", async () => {
    const result = await run("old\n", "new\n", "--check")
    expect(result.code).toBe(1)
    expect(result.stderr).toContain(result.target)
    expect(result.stderr).toContain("bun run sync:demo")
    expect(result.written).toBe("old\n")
  })

  test("--check on a missing target is drift", async () => {
    const result = await run(undefined, "new\n", "--check")
    expect(result.code).toBe(1)
    expect(result.written).toBeUndefined()
  })

  test("without --check a drifted or missing target is written and the run exits 0", async () => {
    expect(await run("old\n", "new\n")).toMatchObject({ code: 0, written: "new\n" })
    expect(await run(undefined, "new\n")).toMatchObject({ code: 0, written: "new\n" })
  })
})

describe("replaceRegion", () => {
  test("replaces the text between the markers", () => {
    const doc = "a\n<!-- x -->\n\nold\n\n<!-- /x -->\nb"
    expect(replaceRegion(doc, "<!-- x -->", "<!-- /x -->", "new")).toBe(
      "a\n<!-- x -->\n\nnew\n\n<!-- /x -->\nb",
    )
  })

  test("keeps a body that holds replacement patterns as text", () => {
    expect(replaceRegion("<!-- x -->\n<!-- /x -->", "<!-- x -->", "<!-- /x -->", "a $& b")).toBe(
      "<!-- x -->\n\na $& b\n\n<!-- /x -->",
    )
  })

  test("throws naming the markers when one is missing", () => {
    expect(() => replaceRegion("nothing", "<!-- x -->", "<!-- /x -->", "new")).toThrow("<!-- x -->")
  })
})
