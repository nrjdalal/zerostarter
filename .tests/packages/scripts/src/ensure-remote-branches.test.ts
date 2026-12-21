import { expect, test } from "bun:test"

import { join } from "pathe"

import {
  markerKey,
  repoSlug,
  settingsUrl,
} from "../../../../packages/scripts/src/ensure-remote-branches"
import { git } from "../../../git"
import { fromRoot } from "../../../root"
import { tmpDir } from "../../../tmp"

test("settingsUrl builds the Actions settings URL from an SSH remote", () => {
  expect(settingsUrl("git@github.com:acme/widgets.git")).toBe(
    "https://github.com/acme/widgets/settings/actions",
  )
})

test("settingsUrl builds the Actions settings URL from an HTTPS remote", () => {
  expect(settingsUrl("https://github.com/acme/widgets.git")).toBe(
    "https://github.com/acme/widgets/settings/actions",
  )
})

test("settingsUrl handles an HTTPS remote without .git and a trailing slash", () => {
  expect(settingsUrl("https://github.com/acme/widgets/")).toBe(
    "https://github.com/acme/widgets/settings/actions",
  )
})

test("settingsUrl returns empty for a non-GitHub remote", () => {
  expect(settingsUrl("https://gitlab.com/acme/widgets.git")).toBe("")
})

test("markerKey is scoped per branch and remote so seeding one does not mark another", () => {
  expect(markerKey("main", "origin")).toBe("zerostarter.seeded.main.origin")
  expect(markerKey("main", "upstream")).toBe("zerostarter.seeded.main.upstream")
  expect(markerKey("staging", "origin")).toBe("zerostarter.seeded.staging.origin")
})

test("markerKey sanitizes a remote name into a valid git-config key", () => {
  expect(markerKey("main", "feature/fork")).toBe("zerostarter.seeded.main.feature-fork")
})

test("markerKey prefixes a digit-leading remote so the key stays a valid git-config name", () => {
  expect(markerKey("main", "2fork")).toBe("zerostarter.seeded.main.r-2fork")
})

test("repoSlug detects GitHub remotes (SSH and HTTPS) and is empty otherwise", () => {
  expect(repoSlug("git@github.com:acme/widgets.git")).toBe("acme/widgets")
  expect(repoSlug("https://github.com/acme/widgets.git")).toBe("acme/widgets")
  expect(repoSlug("https://gitlab.com/acme/widgets.git")).toBe("")
})

// End to end against a throwaway remote: a local bare repo at a path ending in github.com/acme/widgets.git, added by its file:// URL so the hook's GitHub detection matches on Windows too (a joined path there uses backslashes). Every real git call runs (remote get-url, rev-parse, ls-remote, push --no-verify) and the config marker makes the second run a no-op. An insteadOf rewrite would not do: get-url returns the rewritten URL.
const SCRIPT = fromRoot("packages/scripts/src/ensure-remote-branches.ts")

const runHook = (cwd: string): { code: number | null; stderr: string } => {
  const proc = Bun.spawnSync([process.execPath, SCRIPT, "origin"], {
    cwd,
    stderr: "pipe",
    stdin: "ignore",
    stdout: "pipe",
  })
  return { code: proc.exitCode, stderr: proc.stderr.toString() }
}

test("seeds main on a fresh GitHub remote once canary exists, then no-ops via the marker", () => {
  const root = tmpDir("zerostarter-seed")
  const bare = join(root, "github.com", "acme", "widgets.git")
  const work = join(root, "work")
  git(root, "init", "--bare", "-q", bare)
  git(root, "init", "-q", "-b", "canary", work)
  git(work, "config", "user.email", "t@example.com")
  git(work, "config", "user.name", "t")
  git(work, "commit", "-q", "--allow-empty", "-m", "init")
  git(work, "remote", "add", "origin", Bun.pathToFileURL(bare).href)
  git(work, "push", "-q", "origin", "canary")
  git(work, "branch", "main")

  const first = runHook(work)
  expect(first.code).toBe(0)
  expect(first.stderr).toContain("seeding main on origin")
  expect(git(work, "ls-remote", "--heads", "origin", "main")).toContain("refs/heads/main")
  expect(git(work, "config", "--local", "--get", markerKey("main", "origin"))).toBe("true")

  const second = runHook(work)
  expect(second.code).toBe(0)
  expect(second.stderr).toBe("")
})

test("leaves a non-GitHub remote alone", () => {
  const root = tmpDir("zerostarter-seed")
  const work = join(root, "work")
  git(root, "init", "-q", "-b", "canary", work)
  git(work, "remote", "add", "origin", "https://gitlab.com/acme/widgets.git")
  const run = runHook(work)
  expect(run.code).toBe(0)
  expect(run.stderr).toBe("")
})
