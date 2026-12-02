import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { canExecStubs, commit, git, repo, runStep, scratch, stepScript, stub } from "./step"

// The ship is a merge of canary's head into main; the step tags that head, publishes its page from the changelog section the head already carries, and levels canary with main, with gh, bun and bunx stubbed.
const script = await stepScript(
  "auto-release.yml",
  "Tag the ship, publish its page and level canary",
)

const SVGS = [".github/assets/graph-build.svg", "web/next/public/marketing/graph-build.svg"]
const SECTION = "### 🚀 Enhancements\n\n- **web:** Add a thing"

let dir: string
let origin: string
let seed: string
let runner: string
let stubs: string
let head: string
let ship: string

const write = (base: string, path: string, text: string): void => {
  mkdirSync(join(base, path, ".."), { recursive: true })
  writeFileSync(join(base, path), text)
}

const calls = (): string[] => {
  const log = join(dir, "calls.log")
  return Bun.file(log).size === 0 ? [] : readFileSync(log, "utf8").trim().split("\n")
}

// A window from v0.1.0 whose last canary commit is the bot's draft of v0.1.1, merged into main with a merge commit; withSection false leaves the version moved but no section written.
const setup = (withSection = true): void => {
  dir = scratch("auto-release-")
  origin = join(dir, "origin.git")
  seed = join(dir, "seed")
  runner = join(dir, "runner")
  stubs = join(dir, "stubs")
  mkdirSync(seed)
  mkdirSync(stubs)
  writeFileSync(join(dir, "calls.log"), "")
  writeFileSync(join(dir, "released"), "v0.1.0\n")
  git(dir, "init", "-q", "--bare", "-b", "canary", origin)
  repo(seed, "-b", "canary")
  write(seed, "package.json", '{ "version": "0.1.0" }\n')
  write(seed, "CHANGELOG.md", "## v0.1.0\n\n- First\n")
  for (const svg of SVGS) write(seed, svg, "<svg>old</svg>\n")
  commit(seed, "feat: first")
  git(seed, "tag", "v0.1.0")
  git(seed, "branch", "main")
  commit(seed, "feat(web): add a thing")
  write(seed, "package.json", '{ "version": "0.1.1" }\n')
  if (withSection) {
    write(seed, "CHANGELOG.md", `## v0.1.1\n\n${SECTION}\n\n## v0.1.0\n\n- First\n`)
  }
  head = commit(seed, "ci(changelog): update changelog and bump version")
  git(seed, "checkout", "-q", "main")
  git(seed, "merge", "-q", "--no-ff", "canary", "-m", "Merge pull request #1 from o/canary")
  ship = git(seed, "rev-parse", "HEAD")
  git(seed, "remote", "add", "origin", origin)
  git(seed, "push", "-q", "origin", "main", "canary", "v0.1.0")
  git(dir, "clone", "-q", origin, runner)
  repo(runner)
  git(runner, "checkout", "-q", "--detach", ship)
  // one line per call, a newline inside an argument written as \\n
  const log = `args=("$@"); printf '%s %s\\n' "$(basename "$0")" "\${args[*]//$'\\n'/\\\\n}" >> ${join(dir, "calls.log")}`
  stub(
    stubs,
    "gh",
    `${log}\nreleased=${join(dir, "released")}\nif [ "$1 $2" = "release view" ]; then grep -qx "$3" "$released"; exit; fi\nif [ "$1 $2" = "release create" ]; then echo "$3" >> "$released"; fi`,
  )
  stub(
    stubs,
    "bun",
    `${log}\nif [ "$1" = packages/scripts/src/build-sizes.ts ]; then for f in ${SVGS.join(" ")}; do echo "<svg>new</svg>" > "$f"; done; fi`,
  )
  stub(stubs, "bunx", log)
}

const run = () => runStep(script, runner, stubs, { GH_TOKEN: "t", HEAD_SHA: head })
const at = (ref: string): string => git(origin, "rev-parse", ref)

describe.skipIf(!canExecStubs)("auto-release's ship step", () => {
  afterEach(() => rmSync(dir, { force: true, recursive: true }))

  describe("a ship whose head carries its section", () => {
    beforeEach(() => setup())

    test("tags the ship's head, the same boundary as the merged canary head", () => {
      const { code, output } = run()
      expect(output).not.toContain("::error::")
      expect(code).toBe(0)
      expect(at("v0.1.1^{commit}")).toBe(head)
    })

    test("main carries the section at the ship itself", () => {
      expect(run().code).toBe(0)
      expect(git(origin, "show", "main:CHANGELOG.md")).toStartWith("## v0.1.1")
      expect(git(origin, "show", "main:package.json")).toContain('"0.1.1"')
    })

    test("publishes the page from the section", () => {
      expect(run().code).toBe(0)
      const create = calls().find((c) => c.startsWith("gh release create"))
      const notes = `\n${SECTION}`.replaceAll("\n", "\\n")
      expect(create).toBe(`gh release create v0.1.1 --title v0.1.1 --notes ${notes} --latest`)
    })

    test("levels canary with main, then commits the build graph on top", () => {
      expect(run().code).toBe(0)
      expect(git(origin, "rev-list", "--count", "canary..main")).toBe("0")
      expect(at("canary^")).toBe(ship)
      expect(git(origin, "log", "-1", "--format=%s", "canary")).toStartWith("ci(changelog):")
      for (const svg of SVGS) expect(git(origin, "show", `canary:${svg}`)).toBe("<svg>new</svg>")
      expect(calls()).toContain("bunx turbo build")
    })

    test("merges main in when canary moved after the ship", () => {
      write(seed, "x.txt", "later\n")
      git(seed, "checkout", "-q", "canary")
      const later = commit(seed, "fix: land after the ship")
      git(seed, "push", "-q", "origin", "canary")
      git(runner, "fetch", "-q")
      expect(run().code).toBe(0)
      expect(git(origin, "rev-list", "--count", "canary..main")).toBe("0")
      git(origin, "merge-base", "--is-ancestor", later, "canary")
      expect(at("v0.1.1^{commit}")).toBe(head)
    })

    test("a second run changes nothing", () => {
      expect(run().code).toBe(0)
      const canary = at("canary")
      writeFileSync(join(dir, "calls.log"), "")
      const again = run()
      expect(again.code).toBe(0)
      expect(at("canary")).toBe(canary)
      expect(at("v0.1.1^{commit}")).toBe(head)
      expect(calls().filter((c) => c.startsWith("gh release create"))).toEqual([])
    })

    test("a tag already pushed gets its missing page and no second build", () => {
      git(seed, "tag", "v0.1.1", head)
      git(seed, "push", "-q", "origin", "v0.1.1")
      git(runner, "fetch", "-q", "--tags")
      expect(run().code).toBe(0)
      expect(calls().filter((c) => c.startsWith("gh release create"))).toHaveLength(1)
      expect(calls()).not.toContain("bunx turbo build")
      expect(at("canary")).toBe(ship)
    })
  })

  test("a ship with no section for its version tags nothing and still levels canary", () => {
    setup(false)
    const { code } = run()
    expect(code).toBe(0)
    expect(git(origin, "tag", "--list", "v0.1.1")).toBe("")
    expect(calls().filter((c) => c.startsWith("gh release create"))).toEqual([])
    expect(at("canary")).toBe(ship)
  })
})
