import { describe, expect, test } from "bun:test"

import { dropDrafts, hasEntry, run } from "../../../../packages/scripts/src/changelog-draft"

const released = "## v0.1.0\n\n- First\n"

describe("dropDrafts", () => {
  const tagged = (tag: string): boolean => tag === "v0.1.0"

  test("drops each leading section whose version has no tag", () => {
    expect(dropDrafts(`## v0.1.2\n\n- C\n\n## v0.1.1\n\n- B\n\n${released}`, tagged)).toBe(released)
  })

  test("keeps the file whole when its top section is tagged", () => {
    expect(dropDrafts(released, tagged)).toBe(released)
  })

  test("keeps what sits above the first section", () => {
    expect(dropDrafts(`# Changelog\n\n## v0.1.1\n\n- B\n\n${released}`, tagged)).toBe(
      `# Changelog\n\n${released}`,
    )
  })

  test("empties a file of drafts alone", () => {
    expect(dropDrafts("## v0.1.1\n\n- B\n", tagged)).toBe("")
  })
})

describe("hasEntry", () => {
  test("reads the top section only", () => {
    expect(hasEntry(`## v0.1.1\n\n[compare changes](x)\n\n${released}`)).toBe(false)
    expect(hasEntry(`## v0.1.1\n\n### 🩹 Fixes\n\n- Mend\n\n${released}`)).toBe(true)
  })

  test("counts no contributor line as an entry", () => {
    expect(hasEntry("## v0.1.1\n\n### ❤️ Contributors\n\n- Someone\n")).toBe(false)
  })

  test("is false with no section at all", () => {
    expect(hasEntry("")).toBe(false)
  })
})

describe("run", () => {
  test("fails loudly on a command that stalls past its bound", () => {
    expect(() =>
      run([process.execPath, "-e", "await Bun.sleep(5000)"], import.meta.dir, 100),
    ).toThrow("stalled past 100 ms")
  })

  test("fails loudly on a command that fails", () => {
    expect(() => run([process.execPath, "-e", "process.exit(1)"], import.meta.dir)).toThrow(
      "exited 1",
    )
  })
})
