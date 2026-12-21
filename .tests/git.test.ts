import { expect, test } from "bun:test"

import { git } from "./git"
import { tmpDir } from "./tmp"

test("git returns trimmed stdout", () => {
  const dir = tmpDir("git")
  git(dir, "init", "-q", "-b", "canary")
  expect(git(dir, "branch", "--show-current")).toBe("canary")
})

test("git throws with stderr on a nonzero exit", () => {
  const dir = tmpDir("git")
  git(dir, "init", "-q", "-b", "canary")
  expect(() => git(dir, "rev-parse", "--verify", "no-such-ref")).toThrow("ambiguous argument")
})
