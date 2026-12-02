import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test"
import { rmSync } from "node:fs"

import { BOT_REFS, canExecStubs, git, world, type World } from "./step"

let w: World

setDefaultTimeout(60_000)

const ok = (run: { code: number; output: string }): void => {
  expect(run.output).not.toContain("::error::")
  expect(run.code).toBe(0)
}

describe.skipIf(!canExecStubs)("auto-canary-into-main's version and changelog step", () => {
  afterEach(() => {
    const pushes = w.botPushes()
    rmSync(w.dir, { force: true, recursive: true })
    for (const push of pushes) expect(push).toEqual({ kind: "ff", ref: push.ref })
    for (const push of pushes) expect(push.ref).toMatch(BOT_REFS)
  })

  test("commits the window's section with its version, touching those two files alone", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    expect(w.headers()).toEqual(["## v0.1.1", "## v0.1.0"])
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **web:** Add a thing")
    expect(w.version()).toBe("0.1.1")
    expect(git(w.origin, "log", "-1", "--format=%s", "canary")).toBe(
      "ci(changelog): update changelog and bump version",
    )
    expect(git(w.origin, "diff", "--name-only", "canary~1", "canary").split("\n")).toEqual([
      "CHANGELOG.md",
      "package.json",
    ])
  })

  test("a canary push landing during the run is drafted once more at its new head", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    const once = `${w.dir}/moved`
    const run = w.draft({
      MIDDRAFT: `[ -f ${once} ] || { touch ${once}; ${w.seedPush("fix(api): land mid-draft")}; }`,
    })
    ok(run)
    expect(run.output).toContain("canary moved under this run; drafting once more at its new head.")
    expect(git(w.origin, "log", "-2", "--format=%s", "canary").split("\n")).toEqual([
      "ci(changelog): update changelog and bump version",
      "fix(api): land mid-draft",
    ])
    expect(w.headers()).toEqual(["## v0.1.1", "## v0.1.0"])
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **web:** Add a thing")
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **api:** Land mid-draft")
  })

  test("a second canary push during the same run stands down for that push to recompute", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    const run = w.draft({ MIDDRAFT: w.seedPush("fix(api): land mid-draft") })
    ok(run)
    expect(run.output).toContain("canary moved under this run; the next push recomputes it.")
    expect(git(w.origin, "log", "-2", "--format=%s", "canary").split("\n")).toEqual([
      "fix(api): land mid-draft",
      "fix(api): land mid-draft",
    ])
    expect(w.botPushes()).toEqual([])
  })

  test("redrafts the section on the next push rather than stacking a second", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    w.push("fix(api): mend a thing")
    ok(w.draft())
    expect(w.headers()).toEqual(["## v0.1.1", "## v0.1.0"])
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **web:** Add a thing")
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **api:** Mend a thing")
  })

  test("retitles the draft when the window earns a bigger version", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    w.push("feat(api)!: drop a route")
    ok(w.draft())
    expect(w.headers()).toEqual(["## v0.2.0", "## v0.1.0"])
    expect(w.version()).toBe("0.2.0")
  })

  test("a push that adds no entry makes no commit", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    w.push("ci: tune a workflow")
    const before = w.at("canary")
    ok(w.draft())
    expect(w.at("canary")).toBe(before)
  })

  test("a window with no entry writes no section", async () => {
    w = await world()
    const before = w.push("ci: tune a workflow")
    ok(w.draft())
    expect(w.at("canary")).toBe(before)
    expect(w.headers()).toEqual(["## v0.1.0"])
  })

  test("a fresh fork with no changelog and only ci commits stays green and writes no file", async () => {
    w = await world({ changelog: false, first: "ci(init): scaffold from zerostarter" })
    const before = w.push("ci: tune a workflow")
    ok(w.draft())
    expect(w.at("canary")).toBe(before)
    w.push("feat(web): add a thing")
    ok(w.draft())
    expect(w.headers()).toEqual(["## v0.1.0"])
    expect(w.show("canary", "CHANGELOG.md")).toContain("- **web:** Add a thing")
  })

  test("a push while a ship is in flight drafts after the shipped section and never rewrites it", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    w.merge(w.at("canary"))
    w.push("fix(api): mend after the ship")
    const run = w.draft()
    ok(run)
    expect(run.output).toContain("A ship of v0.1.1 is in flight")
    expect(w.headers()).toEqual(["## v0.1.2", "## v0.1.1", "## v0.1.0"])
    const shipped = w.show("canary", "CHANGELOG.md").split("## v0.1.1")[1]
    expect(shipped).toContain("Add a thing")
    expect(shipped).not.toContain("Mend after the ship")
    expect(w.tag("v0.1.1")).toBeNull()
  })

  test("a hand-set version on main with no ship running is not taken for a ship in flight", async () => {
    w = await world()
    w.push("ci: hand-set the version", { "package.json": '{ "name": "x", "version": "0.3.0" }\n' })
    ok(w.draft())
    const merged = w.merge(w.at("canary"))
    git(w.seed, "merge", "-q", "--ff-only", merged)
    git(w.seed, "push", "-q", "origin", "canary")
    w.push("feat(web): add a thing")
    const run = w.draft()
    ok(run)
    expect(run.output).not.toContain("in flight")
    expect(w.headers()).toEqual(["## v0.3.0", "## v0.1.0"])
    expect(w.version()).toBe("0.3.0")
  })
})
