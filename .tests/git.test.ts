import { expect, test } from "bun:test"

import { join } from "pathe"

import { git } from "./git"
import { tmpDir } from "./tmp"

test("git returns trimmed stdout", () => {
  const dir = tmpDir("git")
  git(dir, "init", "-q", "-b", "canary")
  expect(git(dir, "branch", "--show-current")).toBe("canary")
})

test("git throws with stderr on a nonzero exit", () => {
  const dir = tmpDir("git")
  expect(() => git(dir, "status")).toThrow("not a git repository")
})

test("git ignores the host's global git config", async () => {
  const dir = tmpDir("git")
  git(dir, "init", "-q", "-b", "canary")
  const home = tmpDir("git-global")
  await Bun.write(
    join(home, ".gitconfig"),
    "[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = /nonexistent\n",
  )
  const before = process.env.GIT_CONFIG_GLOBAL
  try {
    process.env.GIT_CONFIG_GLOBAL = join(home, ".gitconfig")
    git(dir, "commit", "-q", "--allow-empty", "-m", "chore: one")
    expect(git(dir, "log", "-1", "--pretty=%s")).toBe("chore: one")
  } finally {
    if (before === undefined) delete process.env.GIT_CONFIG_GLOBAL
    else process.env.GIT_CONFIG_GLOBAL = before
  }
})
