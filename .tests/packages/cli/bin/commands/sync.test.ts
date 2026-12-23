import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { delimiter, join, resolve } from "pathe"

import {
  addMissingFeatures,
  fillSkillTables,
  reportReconcile,
  sync,
} from "../../../../../packages/cli/bin/commands/sync"
import { convertRepo } from "../../../../../packages/cli/src/convert"
import { emptyReconcile } from "../../../../../packages/cli/src/skills"
import type { GuideReconcile, SkillReconcile } from "../../../../../packages/cli/src/skills"
import { siteTemplate } from "../../../../../packages/cli/src/templates"
import { features } from "../../../../../packages/config/src/site"
import { git } from "../../../../git"
import { tmpDir } from "../../../../tmp"

let dir: string

const committedRepo = (): void => {
  git(dir, "init", "-q", "-b", "canary")
  git(dir, "config", "user.email", "t@t")
  git(dir, "config", "user.name", "t")
  writeFileSync(join(dir, "mine.txt"), "committed")
  git(dir, "add", "-A")
  git(dir, "commit", "-q", "-m", "init")
}

// Run `fn` and return what it printed (help goes through console.log, the flow through process.stdout.write) and what it threw.
const capture = async (fn: () => unknown): Promise<{ error: string; out: string }> => {
  const chunks: string[] = []
  const write = process.stdout.write
  const log = console.log
  process.stdout.write = ((chunk: string | Uint8Array) => {
    chunks.push(String(chunk))
    return true
  }) as typeof process.stdout.write
  console.log = (...parts: unknown[]) => {
    chunks.push(`${parts.join(" ")}\n`)
  }
  let error = ""
  try {
    await fn()
  } catch (err) {
    error = err instanceof Error ? err.message : String(err)
  } finally {
    process.stdout.write = write
    console.log = log
  }
  return { error, out: stripVTControlCharacters(chunks.join("")) }
}

const report = async (skills: Partial<SkillReconcile>, guide: GuideReconcile = "adopted") =>
  (await capture(() => reportReconcile({ ...emptyReconcile(), ...skills }, guide))).out

beforeEach(() => {
  dir = tmpDir("sync")
})

describe("sync refuses before it fetches or overlays anything", () => {
  test("--help prints the usage and returns before the repo guard", async () => {
    const { error, out } = await capture(() => sync([dir, "--help"]))
    expect(error).toBe("")
    expect(out).toContain("bunx zerostarter sync [dir]")
  })

  test("a directory with no git repository is refused", async () => {
    const { error, out } = await capture(() => sync([dir]))
    expect(error).toContain("Run sync inside an existing fork")
    expect(out).toBe("")
  })

  test("an uncommitted edit is refused, so the sync can land as its own diff", async () => {
    committedRepo()
    writeFileSync(join(dir, "mine.txt"), "edited")
    const { error, out } = await capture(() => sync([dir]))
    expect(error).toContain("uncommitted changes")
    expect(out).toBe("")
    expect(readFileSync(join(dir, "mine.txt"), "utf8")).toBe("edited")
  })
})

describe("the skills tables", () => {
  test("a fork with no skills-manager is told so, with the path to restore", async () => {
    const { out } = await capture(() => fillSkillTables(dir))
    expect(out).toContain(
      "Your fork has no packages/scripts/src/skills-manager.ts, so the AGENTS.md skills tables were not updated.",
    )
    expect(out).toContain("bun packages/scripts/src/skills-manager.ts")
  })
})

describe("the fork's feature flags", () => {
  const forkSite = (body: string): string => {
    mkdirSync(join(dir, "packages/config/src"), { recursive: true })
    const src = `export const site = { name: "acme" }\n\nexport const features = {\n${body}\n}\n`
    writeFileSync(join(dir, "packages/config/src/site.ts"), src)
    return src
  }
  const readSite = () => readFileSync(join(dir, "packages/config/src/site.ts"), "utf8")

  test("a key the starter added since gets the starter's value, and the fork's own values stay", () => {
    const own = Object.keys(features)
      .filter((key) => key !== "organizations")
      .map((key) => `  ${key}: ${key === "blog" ? "false" : "true"}`)
      .join(",\n")
    const before = forkSite(own)
    expect(addMissingFeatures(dir)).toEqual(["organizations"])
    expect(readSite()).toBe(
      before.replace(
        "features = {\n",
        `features = {\n  organizations: ${features.organizations},\n`,
      ),
    )
  })

  test("a site.ts written by siteTemplate gets a dropped key back", () => {
    mkdirSync(join(dir, "packages/config/src"), { recursive: true })
    const src = siteTemplate({ name: "acme" }).replace(/^ {2}waitlist: .*\n/m, "")
    writeFileSync(join(dir, "packages/config/src/site.ts"), src)
    expect(addMissingFeatures(dir)).toEqual(["waitlist"])
    expect(readSite()).toContain("  waitlist: ")
  })

  test("a custom key that ends in a starter key does not stand in for it", () => {
    const own = Object.keys(features)
      .filter((key) => key !== "organizations")
      .map((key) => `  ${key}: true,`)
    const before = forkSite(['  "legacy-organizations": false,', ...own].join("\n"))
    expect(addMissingFeatures(dir)).toEqual(["organizations"])
    expect(readSite()).toBe(
      before.replace(
        "features = {\n",
        `features = {\n  organizations: ${features.organizations},\n`,
      ),
    )
  })

  test("a commented-out key does not stand in for it", () => {
    const own = Object.keys(features)
      .filter((key) => key !== "organizations")
      .map((key) => `  ${key}: true,`)
    const before = forkSite(
      ["  // organizations: true,", "  /* organizations: false */", ...own].join("\n"),
    )
    expect(addMissingFeatures(dir)).toEqual(["organizations"])
    expect(readSite()).toBe(
      before.replace(
        "features = {\n",
        `features = {\n  organizations: ${features.organizations},\n`,
      ),
    )
  })

  test("an example declaration inside a branding string is left alone", () => {
    const own = Object.keys(features)
      .filter((key) => key !== "organizations")
      .map((key) => `  ${key}: true,`)
      .join("\n")
    const example =
      "export const site = {\n  llmsFullPreamble: `\nexport const features = {}\n`,\n}\n\n"
    const before = `${example}export const features = {\n${own}\n}\n`
    mkdirSync(join(dir, "packages/config/src"), { recursive: true })
    writeFileSync(join(dir, "packages/config/src/site.ts"), before)
    expect(addMissingFeatures(dir)).toEqual(["organizations"])
    expect(readSite()).toBe(
      `${example}export const features = {\n  organizations: ${features.organizations},\n${own}\n}\n`,
    )
  })

  test("a fork with every key, quoted or not, is left as it is", () => {
    const before = forkSite(
      Object.keys(features)
        .map((key, i) => (i % 2 ? `  "${key}": false,` : `  ${key}: false,`))
        .join("\n"),
    )
    expect(addMissingFeatures(dir)).toEqual([])
    expect(readSite()).toBe(before)
  })
})

describe("the reconcile report", () => {
  test("says nothing when every skill and the guide took the update", async () => {
    expect(await report({ adopted: ["dev"] })).toBe("")
    expect(await report({}, "absent")).toBe("")
  })

  test("names the skills the fork owns, in the singular for one", async () => {
    const out = await report({ forkOwned: ["brand"] })
    expect(out).toContain("Left 1 skill you own untouched:")
    expect(out).toContain(".agents/skills/brand/SKILL.md")
  })

  test("warns about customized skills and says how to take upstream's", async () => {
    const out = await report({ customized: ["design", "dev"] })
    expect(out).toContain("Kept your edits to 2 skills, so they did not take the update:")
    expect(out).toContain(".agents/skills/design/SKILL.md")
    expect(out).toContain(".agents/skills/dev/SKILL.md")
    expect(out).toContain("delete the skill directory and sync again")
  })

  test("tells an edited guide from a guide the fork wrote itself", async () => {
    const customized = await report({}, "customized")
    expect(customized).toContain("Kept your AGENTS.md, which you have edited")
    expect(customized).not.toContain("full agent guide")

    const forkOwned = await report({}, "forkOwned")
    expect(forkOwned).toContain("The starter now ships its full agent guide")
    expect(forkOwned).not.toContain("which you have edited")
  })

  test("names skills updated with no sync record and how to restore one", async () => {
    const out = await report({ unverified: ["release"] })
    expect(out).toContain("Updated 1 skill with no sync record")
    expect(out).toContain(".agents/skills/release/SKILL.md")
    expect(out).toContain("git restore --source=HEAD -- .agents/skills/<name>/SKILL.md")
  })
})

describe("a sync against a local copy of the starter", () => {
  const env = { ...process.env }
  const read = (root: string, path: string) => readFileSync(join(root, path), "utf8")
  const commit = (root: string, message: string) => {
    git(root, "add", "-A")
    git(root, "commit", "-q", "-m", message)
  }

  // WHY: gitpick fetches from GitHub alone, so a bunx on PATH stands in for it, and git reads the starter's address as `from`.
  const serveStarter = (from: string) => {
    const bin = tmpDir("sync-bin")
    writeFileSync(
      join(bin, "bunx"),
      `#!/bin/sh
case "$2" in gitpick@*) ;; *) exit 0 ;; esac
tree="${bin}/tree"
mkdir "$tree" && git -C "${from}" archive main | tar -x -C "$tree"
grep -v '^#' "$tree/.gitpickignore" | while read -r path; do [ -z "$path" ] || rm -rf "$tree/$path"; done
cp -a "$tree/." "$4"
`,
      { mode: 0o755 },
    )
    Object.assign(process.env, {
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: `url.${from}.insteadOf`,
      GIT_CONFIG_VALUE_0: "https://github.com/nrjdalal/zerostarter.git",
      PATH: `${bin}${delimiter}${env.PATH}`,
    })
  }

  afterEach(() => {
    process.env = { ...env }
  })

  test("the owner's changes and deletions stay, each is named, and the project type checks", async () => {
    const repo = resolve(import.meta.dir, "../../../../..")
    const starter = tmpDir("sync-starter")
    const project = tmpDir("sync-project")
    const INDEX = "api/hono/src/index.ts"
    const NAVBAR = "web/next/src/components/common/navbar.tsx"
    const PAGING = "api/hono/src/lib/paging.ts"
    const ROUTERS = "api/hono/src/routers/index.ts"
    const WORKFLOW = ".github/workflows/auto-labeler.yml"

    // The starter's older version, and a project made from it.
    await Bun.$`git -C ${repo} archive HEAD | tar -x -C ${starter}`
    const moved = [INDEX, NAVBAR, PAGING].map((path) => ({ latest: read(starter, path), path }))
    for (const { latest, path } of moved) writeFileSync(join(starter, path), `${latest}// old\n`)
    git(starter, "init", "-q", "-b", "main")
    commit(starter, "old")
    await Bun.$`git -C ${starter} archive main | tar -x -C ${project}`
    git(project, "init", "-q", "-b", "canary")
    commit(project, "ci(init): scaffold from zerostarter")
    convertRepo(project, { name: "acme" })
    commit(project, "ci(init): re-baseline as acme")

    // The owner mounts a route, deletes a workflow, and has a test of their own.
    const index = read(project, INDEX)
      .replace("agentsRouter, ", "agentsRouter, ticketsRouter, ")
      .replace('  .route("/v1"', '  .route("/tickets", ticketsRouter)\n  .route("/v1"')
    const routers = `${read(project, ROUTERS)}export * from "@/routers/tickets"\n`
    writeFileSync(join(project, INDEX), index)
    writeFileSync(join(project, ROUTERS), routers)
    writeFileSync(
      join(project, "api/hono/src/routers/tickets.ts"),
      'import { Hono } from "hono"\n\nexport const ticketsRouter = new Hono().get("/", (c) => c.json({ data: [] }))\n',
    )
    writeFileSync(
      join(project, "api/hono/src/tickets-client.ts"),
      'import { hc } from "hono/client"\n\nimport type { AppType } from "@/index"\n\nexport const listTickets = () => hc<AppType>("").api.tickets.$get()\n',
    )
    mkdirSync(join(project, ".tests"))
    writeFileSync(join(project, ".tests/git.ts"), "export const mine = true\n")
    rmSync(join(project, WORKFLOW))
    commit(project, "feat: tickets")

    // The starter's latest version, which also starts to ship .tests/.
    for (const { latest, path } of moved) writeFileSync(join(starter, path), latest)
    writeFileSync(join(starter, WORKFLOW), `${read(starter, WORKFLOW)}# new\n`)
    writeFileSync(join(starter, ".tests/git.ts"), `${read(starter, ".tests/git.ts")}// new\n`)
    const ignore = read(starter, ".gitpickignore")
    writeFileSync(join(starter, ".gitpickignore"), ignore.replace("\n.tests/\n", "\n"))
    commit(starter, "new")

    serveStarter(starter)
    const { error, out } = await capture(() => sync([project]))
    expect(error).toBe("")

    expect(read(project, INDEX)).toBe(index)
    expect(read(project, ROUTERS)).toBe(routers)
    expect(read(project, ".tests/git.ts")).toBe("export const mine = true\n")
    expect(existsSync(join(project, WORKFLOW))).toBe(false)
    expect(read(project, PAGING)).toBe(read(starter, PAGING))
    expect(read(project, NAVBAR)).not.toContain("// old")
    expect(read(project, ".tests/tmp.ts")).toBe(read(starter, ".tests/tmp.ts"))

    expect(out.slice(out.indexOf("Kept the files")).replaceAll(project, "<project>"))
      .toBe(`Kept the files you changed or deleted. The starter has nothing new for these:
  │  api/hono/src/routers/index.ts
  ▲  Kept these too, but the starter changed them as well, so your build may need a change from the new version:
  │  .github/workflows/auto-labeler.yml -> .zerostarter/.github/workflows/auto-labeler.yml
  │  .tests/git.ts -> .zerostarter/.tests/git.ts
  │  api/hono/src/index.ts -> .zerostarter/api/hono/src/index.ts
  │
  └  Synced to the latest ZeroStarter. Check it with: bun run --cwd <project> check-types
`)
    for (const path of [WORKFLOW, ".tests/git.ts", INDEX]) {
      expect(read(project, `.zerostarter/${path}`)).toBe(read(starter, path))
    }
    expect(git(project, "status", "--porcelain")).not.toContain(".zerostarter")

    const types = await Bun.$`bun run --cwd ${project} turbo run check-types`.quiet().nothrow()
    expect({ exitCode: types.exitCode, out: types.stdout.toString() }).toMatchObject({
      exitCode: 0,
    })
  }, 120_000)

  test("a history it cannot read stops the sync before it writes anything", async () => {
    committedRepo()
    serveStarter(join(dir, "no-such-starter"))
    const { error } = await capture(() => sync([dir]))
    expect(error).toBe(
      "Could not read the starter's history from https://github.com/nrjdalal/zerostarter.git, so nothing was changed. Check your connection and sync again.",
    )
    expect(git(dir, "status", "--porcelain", "--ignored")).toBe("")
  })
})
