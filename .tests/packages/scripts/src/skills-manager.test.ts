import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"

import { join, resolve } from "pathe"

const REPO = resolve(import.meta.dir, "../../../..")
const MANAGER = "packages/scripts/src/skills-manager.ts"
const README = ".agents/skills/README.md"
const markers =
  "<!-- skills:custom -->\n<!-- /skills:custom -->\n\n<!-- skills:vendored -->\n<!-- /skills:vendored -->\n"

let root: string
const put = (path: string, text: string) => Bun.write(join(root, path), text)
const text = (path: string) => Bun.file(join(root, path)).text()
const manage = (...args: string[]) =>
  Bun.spawnSync(["bun", MANAGER, ...args], { cwd: root, stderr: "pipe", stdout: "pipe" })

// A fork-shaped root holding the real manager, one custom skill and one vendored skill.
beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "zs-skills-manager-"))
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"))
  await put(MANAGER, await Bun.file(join(REPO, MANAGER)).text())
  await put(
    ".agents/skills/dev/SKILL.md",
    "---\nname: dev\ndescription: Start the dev stack.\nsource: local\n---\n",
  )
  await put(
    ".agents/skills/portless/SKILL.md",
    "---\nname: portless\ndescription: Name local URLs.\nsource: portless\n---\n",
  )
})
afterEach(() => {
  rmSync(root, { force: true, recursive: true })
})

describe("skills-manager", () => {
  test("fills the tables in .agents/skills/README.md, linking each skill beside it", async () => {
    await put(README, `# Skills\n\n${markers}`)
    await put("AGENTS.md", "# AGENTS.md\n\nNo tables here.\n")
    expect(manage().exitCode).toBe(0)
    const out = await text(README)
    expect(out).toMatch(
      /<!-- skills:custom -->[\s\S]*\[dev\]\(\.\/dev\/SKILL\.md\)[\s\S]*<!-- \/skills:custom -->/,
    )
    expect(out).toMatch(
      /<!-- skills:vendored -->[\s\S]*\[portless\]\(\.\/portless\/SKILL\.md\)[\s\S]*<!-- \/skills:vendored -->/,
    )
    expect(await text("AGENTS.md")).toBe("# AGENTS.md\n\nNo tables here.\n")
    expect(manage("--check").exitCode).toBe(0)
  })

  // A fork that kept its own AGENTS.md, tables and all, takes the new manager on its next sync; its pre-commit hook must keep passing.
  test("still fills an older fork's tables in AGENTS.md", async () => {
    await put("AGENTS.md", `# AGENTS.md\n\n${markers}`)
    expect(manage().exitCode).toBe(0)
    expect(await text("AGENTS.md")).toContain("[dev](.agents/skills/dev/SKILL.md)")
    expect(manage("--check").exitCode).toBe(0)
  })

  test("fails when neither file holds the markers", async () => {
    await put("AGENTS.md", "# AGENTS.md\n")
    expect(manage().exitCode).not.toBe(0)
  })
})
