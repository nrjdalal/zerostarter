import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { join } from "pathe"

import { nextSteps, reinit } from "../../../../../packages/cli/bin/commands/reinit"
import { git } from "../../../../git"
import { tmpDir } from "../../../../tmp"
import { capture, committedRepo } from "../../command"

let dir: string
const env = { ...process.env }

const plain = (lines: string[]) => lines.map((line) => stripVTControlCharacters(line))

beforeEach(() => {
  dir = tmpDir("reinit")
})

afterEach(() => {
  process.env = { ...env }
})

describe("reinit refuses before it deletes anything", () => {
  test("--help prints the usage and returns before the repo guard", async () => {
    writeFileSync(join(dir, "mine.txt"), "not a repo")
    const { error, out } = await capture(() => reinit([dir, "--help"]))
    expect(error).toBe("")
    expect(out).toContain("bunx zerostarter reinit [dir]")
    expect(readFileSync(join(dir, "mine.txt"), "utf8")).toBe("not a repo")
  })

  test("a directory with no git repository is refused and points at init", async () => {
    writeFileSync(join(dir, "mine.txt"), "not a repo")
    const { error, out } = await capture(() => reinit([dir, "--yes"]))
    expect(error).toContain("use init for a new project")
    expect(out).toBe("")
    expect(readFileSync(join(dir, "mine.txt"), "utf8")).toBe("not a repo")
  })

  test.each([
    ["an uncommitted edit is refused, since the wipe could not bring it back", "mine.txt"],
    ["an untracked file is refused too", "new.txt"],
  ])("%s", async (_, file) => {
    committedRepo(dir)
    writeFileSync(join(dir, file), "edited")
    const { error, out } = await capture(() => reinit([dir, "--yes"]))
    expect(error).toContain("uncommitted changes")
    expect(out).toBe("")
    expect(readFileSync(join(dir, file), "utf8")).toBe("edited")
  })

  test("a repo with no git identity is refused, since the re-scaffold could not be committed", async () => {
    committedRepo(dir)
    git(dir, "config", "--remove-section", "user")
    git(dir, "config", "user.useConfigOnly", "true")
    process.env.GIT_CONFIG_GLOBAL = "/dev/null"
    process.env.GIT_COMMITTER_NAME = "committer alone"
    process.env.GIT_COMMITTER_EMAIL = "committer@example.com"
    const { error, out } = await capture(() => reinit([dir, "--yes"]))
    expect(error).toContain("git config --global user.name")
    expect(out).toBe("")
    expect(readFileSync(join(dir, "mine.txt"), "utf8")).toBe("committed")
  })
})

describe("reinit next steps", () => {
  test("ask for a database URL first while .env has none", () => {
    expect(plain(nextSteps(false))).toEqual([
      "set POSTGRES_URL in .env",
      "bun run db:migrate",
      "bun run dev",
      "git push",
    ])
  })

  test("skip the URL step once .env sets one", () => {
    expect(plain(nextSteps(true))).toEqual(["bun run db:migrate", "bun run dev", "git push"])
  })
})
