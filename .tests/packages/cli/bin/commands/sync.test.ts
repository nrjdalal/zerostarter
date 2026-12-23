import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test"
import { chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { delimiter, join } from "pathe"

import {
  addMissingFeatures,
  fillSkillTables,
  reportReconcile,
  sync,
} from "../../../../../packages/cli/bin/commands/sync"
import { emptyReconcile } from "../../../../../packages/cli/src/skills"
import type { GuideReconcile, SkillReconcile } from "../../../../../packages/cli/src/skills"
import { siteTemplate } from "../../../../../packages/cli/src/templates"
import { features } from "../../../../../packages/config/src/site"
import { git } from "../../../../git"
import { fromRoot } from "../../../../root"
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

describe("a synced package.json", () => {
  const path = process.env.PATH
  afterEach(() => {
    process.env.PATH = path
    mock.restore()
  })

  test("takes the starter's new script and dependency in the order the fork's formatter wants", async () => {
    const starter = tmpDir("starter")
    const bin = tmpDir("bin")
    const manifest = (rel: string, pkg: object) => {
      mkdirSync(join(starter, rel), { recursive: true })
      writeFileSync(join(starter, rel, "package.json"), JSON.stringify(pkg))
    }
    manifest("web/next", { name: "@web/next", portless: { name: "zerostarter" } })
    manifest("api/hono", { name: "@api/hono", portless: { name: "api.zerostarter" } })
    manifest("", { name: "acme", dependencies: { zod: "1" }, scripts: { dev: "d" } })
    cpSync(fromRoot(".oxfmtrc.jsonc"), join(starter, ".oxfmtrc.jsonc"))
    cpSync(starter, dir, { recursive: true })
    committedRepo()
    manifest("", {
      name: "zerostarter",
      dependencies: { hono: "1", zod: "1" },
      scripts: { build: "b", dev: "d" },
    })

    // WHY: bunx stands in for gitpick's overlay and bun for its install, so the sync needs no network
    const stub = (name: string, body: string) => {
      writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`)
      chmodSync(join(bin, name), 0o755)
    }
    stub("bunx", `cp -R "${starter}/." "$4"`)
    stub("bun", `[ "$1" = install ] || exec "${process.execPath}" "$@"`)
    process.env.PATH = `${bin}${delimiter}${path}`
    spyOn(globalThis, "fetch").mockResolvedValue(new Response("# PRESERVE_ON_SYNC - bun.lock"))

    expect((await capture(() => sync([dir]))).error).toBe("")
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
    expect(Object.keys(pkg.dependencies)).toEqual(["hono", "zod"])
    expect(Object.keys(pkg.scripts)).toEqual(["build", "dev"])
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
