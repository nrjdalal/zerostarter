import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { canExecStubs, commit, git, repo, root, runStep, scratch, stepScript, stub } from "./step"

// Each push to canary redrafts the window's changelog section beside its version, so the ship PR's head carries both. The step runs the real release-version, changelog-manager and changelogen (authors off, so no network) on a scratch repo; install and fmt are stubbed.
const script = await stepScript(
  "auto-canary-into-main.yml",
  "Move the version and the changelog forward to what the window has earned",
)

let dir: string
let origin: string
let seed: string
let runner: string
let stubs: string

const push = (message: string): void => {
  commit(seed, message)
  git(seed, "push", "-q", "origin", "canary")
}

const run = () => {
  git(runner, "fetch", "-q", "--tags", "origin")
  git(runner, "checkout", "-q", "-B", "canary", "origin/canary")
  return runStep(script, runner, stubs, { GITHUB_REPOSITORY: "o/r", GITHUB_TOKEN: "" })
}

const changelog = (): string => git(origin, "show", "canary:CHANGELOG.md")
const headers = (): string[] => changelog().match(/^## v.*$/gm) ?? []

describe.skipIf(!canExecStubs)("auto-canary-into-main's version and changelog step", () => {
  beforeEach(() => {
    dir = scratch("auto-canary-into-main-")
    origin = join(dir, "origin.git")
    seed = join(dir, "seed")
    runner = join(dir, "runner")
    stubs = join(dir, "stubs")
    mkdirSync(seed)
    mkdirSync(stubs)
    git(dir, "init", "-q", "--bare", "-b", "canary", origin)
    repo(seed, "-b", "canary")
    writeFileSync(join(seed, "package.json"), '{ "name": "x", "version": "0.1.0" }\n')
    writeFileSync(join(seed, "CHANGELOG.md"), "## v0.1.0\n\n- First\n")
    copyFileSync(join(root, "changelog.config.json"), join(seed, "changelog.config.json"))
    commit(seed, "feat: first")
    git(seed, "tag", "v0.1.0")
    git(seed, "remote", "add", "origin", origin)
    git(seed, "push", "-q", "origin", "canary", "v0.1.0")
    git(dir, "clone", "-q", origin, runner)
    repo(runner)
    const bun = process.execPath
    stub(
      stubs,
      "bun",
      `case "$1" in\n  install|fmt) exit 0 ;;\n  packages/*) s="$1"; shift; exec "${bun}" "${root}/$s" "$@" ;;\n  *) exec "${bun}" "$@" ;;\nesac`,
    )
    stub(
      stubs,
      "bunx",
      `[ "$1" = changelogen ] || exit 1\nshift\nexec "${bun}" "${root}/node_modules/changelogen/dist/cli.mjs" "$@" --noAuthors`,
    )
  })

  afterEach(() => rmSync(dir, { force: true, recursive: true }))

  test("commits the window's section with its version", () => {
    push("feat(web): add a thing")
    const { code, output } = run()
    expect(output).not.toContain("::error::")
    expect(code).toBe(0)
    expect(headers()).toEqual(["## v0.1.1", "## v0.1.0"])
    expect(changelog()).toContain("- **web:** Add a thing")
    expect(git(origin, "show", "canary:package.json")).toContain('"0.1.1"')
    expect(git(origin, "log", "-1", "--format=%s", "canary")).toStartWith("ci(changelog):")
  })

  test("redrafts the section on the next push rather than stacking a second", () => {
    push("feat(web): add a thing")
    expect(run().code).toBe(0)
    push("fix(api): mend a thing")
    expect(run().code).toBe(0)
    expect(headers()).toEqual(["## v0.1.1", "## v0.1.0"])
    expect(changelog()).toContain("- **web:** Add a thing")
    expect(changelog()).toContain("- **api:** Mend a thing")
  })

  test("retitles the draft when the window earns a bigger version", () => {
    push("feat(web): add a thing")
    expect(run().code).toBe(0)
    push("feat(api)!: drop a route")
    expect(run().code).toBe(0)
    expect(headers()).toEqual(["## v0.2.0", "## v0.1.0"])
    expect(git(origin, "show", "canary:package.json")).toContain('"0.2.0"')
  })

  test("a push that adds no entry makes no commit", () => {
    push("feat(web): add a thing")
    expect(run().code).toBe(0)
    push("ci: tune a workflow")
    const before = git(origin, "rev-parse", "canary")
    expect(run().code).toBe(0)
    expect(git(origin, "rev-parse", "canary")).toBe(before)
  })

  test("a window with no entry writes no section", () => {
    push("ci: tune a workflow")
    const before = git(origin, "rev-parse", "canary")
    expect(run().code).toBe(0)
    expect(git(origin, "rev-parse", "canary")).toBe(before)
    expect(headers()).toEqual(["## v0.1.0"])
  })
})
