import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test"
import { rmSync } from "node:fs"

import { BOT_REFS, canExecStubs, git, SVGS, world, type World } from "./step"

let w: World

setDefaultTimeout(60_000)

const ok = (run: { code: number; output: string }): void => {
  expect(run.output).not.toContain("::error::")
  expect(run.code).toBe(0)
}

const contains = (ancestor: string, ref: string): boolean =>
  Bun.spawnSync(["git", "merge-base", "--is-ancestor", ancestor, ref], { cwd: w.origin })
    .exitCode === 0

const log = (range: string): string[] =>
  git(w.origin, "log", "--format=%s", range).split("\n").filter(Boolean)

const created = (): string[] => w.calls().filter((c) => c.startsWith("gh release create"))

const notes = (tag: string): string => {
  const call = created().find((c) => c.startsWith(`gh release create ${tag} `))
  return (call ?? "").replaceAll("\\n", "\n")
}

const shipped = async (): Promise<{ head: string; merged: string }> => {
  w = await world()
  w.push("feat(web): add a thing")
  ok(w.draft())
  const head = w.at("canary")
  return { head, merged: w.merge(head) }
}

const levelled = (merged: string): void => {
  expect(git(w.origin, "rev-list", "--count", "canary..main")).toBe("0")
  expect(contains(merged, "canary")).toBe(true)
}

describe.skipIf(!canExecStubs)("auto-release's ship step", () => {
  afterEach(() => {
    const pushes = w.botPushes()
    rmSync(w.dir, { force: true, recursive: true })
    for (const push of pushes) expect(push).toEqual({ kind: "ff", ref: push.ref })
    for (const push of pushes) expect(push.ref).toMatch(BOT_REFS)
  })

  describe("the normal path, the head carrying its own draft", () => {
    test("main carries vN's section and version at the merge itself", async () => {
      const { merged } = await shipped()
      expect(w.headers(merged)).toEqual(["## v0.1.1", "## v0.1.0"])
      expect(w.version(merged)).toBe("0.1.1")
    })

    test("tags the ship's head and publishes the page from its section, never taking the fallback", async () => {
      const { head, merged } = await shipped()
      ok(w.ship(head))
      expect(w.tag("v0.1.1")).toBe(head)
      expect(notes("v0.1.1")).toContain("- **web:** Add a thing")
      expect(notes("v0.1.1")).toEndWith(" --latest")
      expect(log(`${merged}..canary`)).toEqual([
        "ci(changelog): refresh the build graph for v0.1.1",
      ])
      expect(w.show("canary", "CHANGELOG.md")).toBe(w.show(merged, "CHANGELOG.md"))
      expect(git(w.origin, "describe", "--tags", "--abbrev=0", "--match", "v*", "canary")).toBe(
        "v0.1.1",
      )
    })

    test("levels canary with main, then commits the build graph on top", async () => {
      const { merged } = await shipped()
      ok(w.ship(w.at("canary")))
      levelled(merged)
      expect(w.at("canary^")).toBe(merged)
      for (const svg of SVGS) expect(w.show("canary", svg)).not.toBe("<svg>old</svg>")
      expect(w.calls()).toContain("bunx turbo build")
    })

    test("merges main in when canary moved after the ship", async () => {
      const { head, merged } = await shipped()
      const later = w.push("fix(api): land after the ship")
      ok(w.ship(head))
      levelled(merged)
      expect(contains(later, "canary")).toBe(true)
      expect(w.tag("v0.1.1")).toBe(head)
    })

    test("a push refused because canary moved during the run is levelled once more", async () => {
      const { head, merged } = await shipped()
      ok(w.ship(head, { MIDRUN: w.seedPush("fix(api): land mid-run") }))
      levelled(merged)
      expect(log("canary")).toContain("fix(api): land mid-run")
      expect(w.tag("v0.1.1")).toBe(head)
    })

    test("a second run changes nothing", async () => {
      const { head } = await shipped()
      ok(w.ship(head))
      const canary = w.at("canary")
      w.clearCalls()
      ok(w.ship(head))
      expect(w.at("canary")).toBe(canary)
      expect(w.tag("v0.1.1")).toBe(head)
      expect(created()).toEqual([])
      expect(w.calls()).not.toContain("bunx turbo build")
    })
  })

  describe("a head merged before its last push's draft landed", () => {
    const stale = async (): Promise<{ head: string; merged: string }> => {
      w = await world()
      w.push("feat(web): add a thing")
      ok(w.draft())
      const head = w.push("feat(api)!: drop a route")
      return { head, merged: w.merge(head) }
    }

    test("ships the fresh version and notes, and canary carries them for the next ship", async () => {
      const { head, merged } = await stale()
      ok(w.draft())
      ok(w.ship(head))
      expect(w.headers(merged)).toEqual(["## v0.1.1", "## v0.1.0"])
      expect(w.tag("v0.2.0")).toBe(head)
      expect(w.tag("v0.1.1")).toBeNull()
      expect(notes("v0.2.0")).toContain("Add a thing")
      expect(notes("v0.2.0")).toContain("Drop a route")
      levelled(merged)
      expect(w.headers()).toEqual(["## v0.2.0", "## v0.1.0"])
      expect(w.version()).toBe("0.2.0")
      w.push("fix(web): mend a thing")
      ok(w.draft())
      expect(w.headers()).toEqual(["## v0.2.1", "## v0.2.0", "## v0.1.0"])
      expect(w.show("canary", "CHANGELOG.md").split("## v0.2.0")[1]).toContain("Drop a route")
    })

    test("the same when the ship lands before the late draft, whose second try then finds nothing to change", async () => {
      const { head, merged } = await stale()
      const late = w.draftLater()
      ok(w.ship(head))
      ok(late())
      expect(w.tag("v0.2.0")).toBe(head)
      levelled(merged)
      expect(w.headers()).toEqual(["## v0.2.0", "## v0.1.0"])
      expect(log(`${merged}..canary`)).toEqual(["ci(changelog): update changelog and bump version"])
    })
  })

  test("a canary push during the ship run keeps the shipped section as shipped", async () => {
    const { head, merged } = await shipped()
    w.push("fix(api): mend during the ship")
    ok(w.draft())
    ok(w.ship(head))
    levelled(merged)
    expect(notes("v0.1.1")).not.toContain("Mend during the ship")
    w.push("fix(api): mend after")
    ok(w.draft())
    expect(w.headers()).toEqual(["## v0.1.2", "## v0.1.1", "## v0.1.0"])
    const [later, shippedSection] = w.show("canary", "CHANGELOG.md").split("## v0.1.1")
    expect(shippedSection).not.toContain("Mend during the ship")
    expect(later).toContain("Mend during the ship")
    expect(later).toContain("Mend after")
  })

  test("a draft for a push during the ship run, beaten by the run's level, drafts once more after the ship", async () => {
    const { head, merged } = await shipped()
    w.push("fix(api): mend during the ship")
    const late = w.draftLater()
    ok(w.ship(head))
    const run = late()
    ok(run)
    expect(run.output).toContain("A ship of v0.1.1 is in flight; drafting the window after it.")
    expect(run.output).toContain("canary moved under this run; drafting once more at its new head.")
    levelled(merged)
    expect(w.headers()).toEqual(["## v0.1.2", "## v0.1.1", "## v0.1.0"])
    const [later, shippedSection] = w.show("canary", "CHANGELOG.md").split("## v0.1.1")
    expect(later).toContain("Mend during the ship")
    expect(shippedSection).not.toContain("Mend during the ship")
    expect(w.tag("v0.1.1")).toBe(head)
  })

  test("a ship squashed into main still tags, publishes and levels canary", async () => {
    w = await world()
    w.push("feat(web): add a thing")
    ok(w.draft())
    const head = w.at("canary")
    git(w.seed, "fetch", "-q", "origin")
    git(w.seed, "checkout", "-q", "-B", "main", "origin/main")
    git(w.seed, "merge", "-q", "--squash", head)
    git(w.seed, "commit", "-q", "-m", "ci(release): merge canary into main (#1)")
    git(w.seed, "push", "-q", "origin", "main")
    git(w.seed, "checkout", "-q", "canary")
    const squashed = w.at("main")
    expect(w.headers(squashed)).toEqual(["## v0.1.1", "## v0.1.0"])
    ok(w.ship(head))
    expect(w.tag("v0.1.1")).toBe(head)
    expect(notes("v0.1.1")).toContain("- **web:** Add a thing")
    levelled(squashed)
  })

  test("the bot pushes canary as a fast-forward and the version tag alone, and main moves only by the merge", async () => {
    const { head, merged } = await shipped()
    ok(w.ship(head))
    w.push("fix(api): mend after")
    ok(w.draft())
    expect(w.botPushes()).toEqual([
      { kind: "ff", ref: "refs/heads/canary" },
      { kind: "ff", ref: "refs/heads/canary" },
      { kind: "ff", ref: "refs/tags/v0.1.1" },
      { kind: "ff", ref: "refs/heads/canary" },
    ])
    expect(w.at("main")).toBe(merged)
  })

  test("a ship with no entry tags nothing and still levels canary", async () => {
    w = await world()
    const head = w.push("ci: tune a workflow")
    ok(w.draft())
    const merged = w.merge(head)
    const run = w.ship(head)
    ok(run)
    expect(run.output).toContain("No releasable changelog content, skipping release")
    expect(git(w.origin, "tag", "--list", "v0.1.1")).toBe("")
    expect(created()).toEqual([])
    expect(w.at("canary")).toBe(merged)
  })

  test("a ship of bot commits alone backfills the last page", async () => {
    const { head } = await shipped()
    const first = w.ship(head, { GH_FAIL: "1" })
    expect(first.code).not.toBe(0)
    expect(w.tag("v0.1.1")).toBe(head)
    const second = w.at("canary")
    const merged = w.merge(second)
    const run = w.ship(second)
    ok(run)
    expect(run.output).toContain("No releasable commits since v0.1.1")
    expect(w.pages()).toContain("v0.1.1")
    expect(w.tag("v0.1.2")).toBeNull()
    levelled(merged)
  })

  test("a tag for the version at another commit fails loudly and changes nothing", async () => {
    const { head, merged } = await shipped()
    git(w.seed, "tag", "v0.1.1", `${merged}^1`)
    git(w.seed, "push", "-q", "origin", "v0.1.1")
    const canary = w.at("canary")
    const run = w.ship(head)
    expect(run.code).not.toBe(0)
    expect(run.output).toContain("::error::tag v0.1.1 exists at")
    expect(w.at("canary")).toBe(canary)
    expect(created()).toEqual([])
  })

  test("a version below the last tag stops loudly", async () => {
    const { head } = await shipped()
    git(w.seed, "tag", "v0.5.0", `${head}^`)
    git(w.seed, "push", "-q", "origin", "v0.5.0")
    const canary = w.at("canary")
    const run = w.ship(head)
    expect(run.code).not.toBe(0)
    expect(run.output).toContain("below the last release v0.5.0")
    expect(w.at("canary")).toBe(canary)
  })

  describe("a run stopped at each step leaves both branches and the tags valid, and a re-run completes", () => {
    const stops: [string, Record<string, string>][] = [
      ["the install", { FAIL_AT: "install" }],
      ["the draft check", { FAIL_AT: "packages/scripts/src/changelog-draft.ts" }],
      ["the build", { FAIL_AT: "turbo" }],
      ["the build graph", { FAIL_AT: "packages/scripts/src/build-sizes.ts" }],
      ["the push", { REFUSE: "1" }],
      ["the page", { GH_FAIL: "1" }],
    ]
    for (const [step, env] of stops) {
      test(step, async () => {
        const { head, merged } = await shipped()
        const canary = w.at("canary")
        w.refuse(env.REFUSE === "1")
        const failed = w.ship(head, env)
        w.refuse(false)
        expect(failed.code).not.toBe(0)
        expect(w.at("main")).toBe(merged)
        const tag = w.tag("v0.1.1")
        if (tag === null) expect(w.at("canary")).toBe(canary)
        else {
          expect(tag).toBe(head)
          levelled(merged)
        }
        ok(w.ship(head))
        expect(w.tag("v0.1.1")).toBe(head)
        levelled(merged)
        expect(w.pages()).toContain("v0.1.1")
        expect(created().filter((c) => c.startsWith("gh release create v0.1.1 "))).toHaveLength(
          env.GH_FAIL ? 2 : 1,
        )
      })
    }

    test("the fresh version's write on the fallback path", async () => {
      w = await world()
      w.push("feat(web): add a thing")
      ok(w.draft())
      const head = w.push("feat(api)!: drop a route")
      const merged = w.merge(head)
      const canary = w.at("canary")
      const failed = w.ship(head, { FAIL_AT: "-e" })
      expect(failed.code).not.toBe(0)
      expect(w.at("canary")).toBe(canary)
      expect(w.tag("v0.2.0")).toBeNull()
      ok(w.ship(head))
      expect(w.tag("v0.2.0")).toBe(head)
      levelled(merged)
      expect(w.version()).toBe("0.2.0")
    })
  })
})
