import { afterEach, beforeEach, expect, spyOn, test } from "bun:test"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"

import { join } from "pathe"

import {
  bunAvailable,
  bunInstall,
  gitBranch,
  gitCommitAll,
  gitInit,
  gitIsClean,
  gitResetHard,
  gitRestore,
  requireGitIdentity,
  withRollback,
} from "../../../../packages/cli/src/git"
import { git } from "../../../git"
import { tmpDir } from "../../../tmp"

let dir: string
const env = { ...process.env }

beforeEach(() => {
  dir = tmpDir("git")
  git(dir, "init", "-q", "-b", "canary")
  // WHY: the cli's own spawn runs git without the helper's identity env, so the repo sets its own identity here.
  git(dir, "config", "user.email", "t@t")
  git(dir, "config", "user.name", "t")
})

afterEach(() => {
  process.env = { ...env }
})

// WHY: one git start, gitInit's own; a second one timed this test out at 30 s in a loaded full suite.
test("gitInit starts a repo on the canary branch", async () => {
  const fresh = tmpDir("git2")
  await gitInit(fresh)
  expect(readFileSync(join(fresh, ".git/HEAD"), "utf8")).toBe("ref: refs/heads/canary\n")
})

test("gitIsClean reflects the working tree, including untracked files", async () => {
  writeFileSync(join(dir, "a.txt"), "1")
  await gitCommitAll(dir, "init")
  expect(await gitIsClean(dir)).toBe(true)
  writeFileSync(join(dir, "b.txt"), "2")
  expect(await gitIsClean(dir)).toBe(false)
  git(dir, "config", "status.showUntrackedFiles", "no")
  expect(await gitIsClean(dir)).toBe(false)
})

test("gitCommitAll stages everything and no-ops on a clean tree", async () => {
  writeFileSync(join(dir, "a.txt"), "1")
  await gitCommitAll(dir, "one")
  expect(git(dir, "log", "--oneline").trim().split("\n")).toHaveLength(1)
  await gitCommitAll(dir, "empty")
  expect(git(dir, "log", "--oneline").trim().split("\n")).toHaveLength(1)
})

test("gitCommitAll says so when git refuses the commit, and leaves the files staged", async () => {
  git(dir, "config", "commit.gpgsign", "true")
  git(dir, "config", "gpg.program", "false")
  writeFileSync(join(dir, "a.txt"), "1")
  await expect(gitCommitAll(dir, "one")).rejects.toThrow("git commit")
  expect(readFileSync(join(dir, "a.txt"), "utf8")).toBe("1")
  expect(git(dir, "status", "--porcelain").trim()).toBe("A  a.txt")
})

test("gitBranch creates a branch at HEAD without checking it out", async () => {
  writeFileSync(join(dir, "a.txt"), "1")
  await gitCommitAll(dir, "init")
  await gitBranch(dir, "main")
  expect(git(dir, "branch", "--list", "main").trim()).toContain("main")
  expect(git(dir, "symbolic-ref", "--short", "HEAD").trim()).not.toBe("main")
})

test("gitRestore restores a committed path and skips an untracked one", async () => {
  writeFileSync(join(dir, "keep.txt"), "orig")
  await gitCommitAll(dir, "init")
  writeFileSync(join(dir, "keep.txt"), "changed")
  await gitRestore(dir, ["keep.txt", "never-tracked.txt"])
  expect(readFileSync(join(dir, "keep.txt"), "utf8")).toBe("orig")
})

test("gitRestore drops overlay-added untracked files under a preserved dir", async () => {
  mkdirSync(join(dir, "db"))
  writeFileSync(join(dir, "db/0000.sql"), "base")
  await gitCommitAll(dir, "init")
  // simulate the overlay: overwrite the tracked migration and add a starter one the fork never had
  writeFileSync(join(dir, "db/0000.sql"), "overlaid")
  writeFileSync(join(dir, "db/0001_orphan.sql"), "starter")
  await gitRestore(dir, ["db"])
  expect(readFileSync(join(dir, "db/0000.sql"), "utf8")).toBe("base")
  expect(existsSync(join(dir, "db/0001_orphan.sql"))).toBe(false)
})

const fail = () => {
  throw Object.assign(new Error("bun --version ENOENT"), { code: "ENOENT" })
}

test("bunAvailable is true when the probe succeeds, false when it fails", async () => {
  // no runtime signal, no bun user-agent → only the probe decides
  expect(await bunAvailable(() => {}, false, "")).toBe(true)
  expect(await bunAvailable(fail, false, "")).toBe(false)
})

test("bunAvailable trusts the Bun runtime and the bunx user-agent without probing", async () => {
  // a failing probe must not matter once a trustworthy signal is present
  expect(await bunAvailable(fail, true, "")).toBe(true)
  expect(await bunAvailable(fail, false, "bun/1.3.14 npm/? node/v24")).toBe(true)
  expect(await bunAvailable(fail, false, "npm/10.8.0 node/v22")).toBe(false)
})

test("gitResetHard restores tracked files, removes untracked, keeps gitignored", async () => {
  writeFileSync(join(dir, ".gitignore"), "ignored/\n")
  writeFileSync(join(dir, "src.txt"), "orig")
  await gitCommitAll(dir, "init")
  writeFileSync(join(dir, "src.txt"), "changed")
  writeFileSync(join(dir, "new.txt"), "untracked")
  mkdirSync(join(dir, "ignored"))
  writeFileSync(join(dir, "ignored/x"), "keep")

  await gitResetHard(dir)

  expect(readFileSync(join(dir, "src.txt"), "utf8")).toBe("orig")
  expect(existsSync(join(dir, "new.txt"))).toBe(false)
  expect(existsSync(join(dir, "ignored/x"))).toBe(true)
})

test("withRollback returns what its callback returns, and rolls back on a throw", async () => {
  writeFileSync(join(dir, "a.txt"), "orig")
  await gitCommitAll(dir, "init")
  expect(await withRollback(dir, "rolled back", async () => ({ guide: "kept" }))).toEqual({
    guide: "kept",
  })
  await expect(
    withRollback(dir, "rolled back", () => {
      writeFileSync(join(dir, "a.txt"), "changed")
      throw new Error("boom")
    }),
  ).rejects.toThrow("boom")
  expect(readFileSync(join(dir, "a.txt"), "utf8")).toBe("orig")
})

test("requireGitIdentity takes a gitdir rule's identity for a folder that does not exist yet", async () => {
  const config = join(dir, "gitconfig")
  process.env.GIT_CONFIG_GLOBAL = config
  const unset = "[user]\n  useConfigOnly = true\n"
  writeFileSync(join(dir, "work"), "[user]\n  name = t\n  email = t@t\n")
  // WHY: join writes forward slashes on Windows too, where git reads a backslash in a config as an escape
  writeFileSync(
    config,
    `${unset}[includeIf "gitdir:${join(dir, "/")}"]\n  path = ${join(dir, "work")}\n`,
  )
  await requireGitIdentity(join(dir, "clients/my-app"))
  writeFileSync(config, unset)
  await expect(requireGitIdentity(join(dir, "clients/my-app"))).rejects.toThrow(
    "missing a name or email",
  )
})

test("requireGitIdentity takes a name and email from the environment", async () => {
  writeFileSync(join(dir, "gitconfig"), "[user]\n  useConfigOnly = true\n")
  process.env.GIT_CONFIG_GLOBAL = join(dir, "gitconfig")
  for (const role of ["AUTHOR", "COMMITTER"]) {
    process.env[`GIT_${role}_NAME`] = "t"
    process.env[`GIT_${role}_EMAIL`] = "t@t"
  }
  await requireGitIdentity(tmpDir("git-env"))
})

test("bunInstall leaves out bun's lines on a blocked script and a removed package", async () => {
  const app = join(dir, "package.json")
  await Bun.write(
    join(dir, "dep/package.json"),
    '{ "name": "dep", "scripts": { "postinstall": "exit 1" }, "version": "1.0.0" }',
  )
  await Bun.write(join(dir, "gone/package.json"), '{ "name": "gone", "version": "1.0.0" }')
  const { isTTY } = process.stdout
  let printed = ""
  const write = spyOn(process.stdout, "write").mockImplementation(() => true)
  Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: true })
  try {
    await Bun.write(app, '{ "dependencies": { "dep": "file:./dep", "gone": "file:./gone" } }')
    await bunInstall(dir)
    await Bun.write(app, '{ "dependencies": { "dep": "file:./dep" } }')
    await bunInstall(dir)
  } finally {
    printed = write.mock.calls.join("")
    Object.defineProperty(process.stdout, "isTTY", { configurable: true, value: isTTY })
    write.mockRestore()
  }
  expect(existsSync(join(dir, "node_modules/dep"))).toBe(true)
  expect(printed).toContain("Installed dependencies")
  expect(printed).not.toMatch(/blocked|removed/i)
})
