import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { stripVTControlCharacters } from "node:util"

import { join } from "pathe"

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
    expect(customized).toContain(
      "Kept your text in AGENTS.md, which you have edited. Sync writes only its generated skills tables.",
    )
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
  const GENERATOR = "packages/scripts/src/sync-schema.ts"
  const SCHEMA = "packages/db/src/schema"

  afterEach(() => {
    delete process.env.GIT_CONFIG_COUNT
    delete process.env.GIT_CONFIG_KEY_0
    delete process.env.GIT_CONFIG_VALUE_0
  })

  const ship = async (starter: string, files: Record<string, string>) => {
    for (const [path, content] of Object.entries(files))
      await Bun.write(join(starter, path), content)
    git(starter, "add", "-A")
    git(starter, "commit", "-q", "-m", "ship")
  }

  test("the owner's changes and deletions stay, each is named, and the project type checks", async () => {
    const INDEX = "api/hono/src/index.ts"
    const LINK = ".github/skills"
    const NAVBAR = "web/next/src/components/common/navbar.tsx"
    const NOTICE = ".github/licenses/zerostarter.md"
    const PAGING = "api/hono/src/lib/paging.ts"
    const REVIVED = ".github/workflows/auto-canary-into-main.yml"
    const ROUTERS = "api/hono/src/routers/index.ts"
    const SECRET = "mine/secret.txt"
    const SETTINGS = ".vscode/settings.json"
    const SITE = "packages/config/src/site.ts"
    const TABLE = "packages/db/src/schema/file.ts"
    const WORKFLOW = ".github/workflows/auto-labeler.yml"
    const starter = tmpDir("sync-starter")
    git(starter, "init", "-q", "-b", "main")
    // WHY: sharing the repo's objects gives the starter this commit's files without its history, which CI's checkout lacks
    const objects = git(fromRoot(), "rev-parse", "--path-format=absolute", "--git-path", "objects")
    await Bun.write(join(starter, ".git/objects/info/alternates"), `${objects}\n`)
    git(starter, "read-tree", git(fromRoot(), "rev-parse", "HEAD^{tree}"))
    git(starter, "checkout-index", "-a")
    await Bun.write(
      join(starter, "packages/extra/package.json"),
      '{ "name": "@packages/extra", "private": true }\n',
    )
    const honoPkg = readFileSync(join(starter, "api/hono/package.json"), "utf8")
    await Bun.write(
      join(starter, "api/hono/package.json"),
      honoPkg.replace('"dependencies": {', '"dependencies": { "@packages/extra": "workspace:*",'),
    )
    git(starter, "add", "-A")
    git(starter, "commit", "-q", "-m", "first")
    const latest = [INDEX, NAVBAR, NOTICE, PAGING, REVIVED].map(
      (path) => [path, readFileSync(join(starter, path), "utf8")] as const,
    )
    for (const [path, content] of latest) await Bun.write(join(starter, path), `${content}// old\n`)
    for (const path of [NOTICE, REVIVED]) rmSync(join(starter, path))
    git(starter, "add", "-A")
    git(starter, "commit", "-q", "-m", "old")

    const project = join(tmpDir("sync-project"), "acme")
    git(starter, "clone", "-q", starter, project)
    convertRepo(project, { name: "acme" })
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "ci(init): re-baseline as acme")

    const index = readFileSync(join(project, INDEX), "utf8")
      .replace("agentsRouter, ", "agentsRouter, ticketsRouter, ")
      .replace('  .route("/v1"', '  .route("/tickets", ticketsRouter)\n  .route("/v1"')
    const own = {
      ".gitignore": readFileSync(join(project, ".gitignore"), "utf8").replace(
        ".zerostarter/\n",
        `mine/\n${SETTINGS}\n`,
      ),
      ".tests/git.ts": "export const mine = true\n",
      "api/hono/src/routers/tickets.ts":
        'import { Hono } from "hono"\n\nexport const ticketsRouter = new Hono().get("/", (c) => c.json({ data: [] }))\n',
      "api/hono/src/tickets-client.ts":
        'import { hc } from "hono/client"\n\nimport type { AppType } from "@/index"\n\nexport const listTickets = () => hc<AppType>("").api.tickets.$get()\n',
      [INDEX]: index,
      "packages/db/src/schema/ticket.ts": "export const ticket = 1\n",
      "packages/mine/package.json": '{"version":"0.0.0","private":true,"name":"@packages/mine"}',
      [ROUTERS]: `${readFileSync(join(project, ROUTERS), "utf8")}export * from "@/routers/tickets"\n`,
      [SETTINGS]: '{ "mine": true }\n',
      // WHY: a project made before the text for /llms-full.txt moved holds it in site.ts, and its docs.config.ts has none
      [SITE]: `${readFileSync(join(project, SITE), "utf8").replace(
        /^ {2}social: /m,
        '  llmsFullPreamble: "Acme sells tickets.",\n$&',
      )}export   const mine = 1\n`,
      "web/next/docs.config.ts": readFileSync(
        join(project, "web/next/docs.config.ts"),
        "utf8",
      ).replace(/^.*\n {2}llmsFullPreamble: "",\n/m, ""),
    }
    expect(own["web/next/docs.config.ts"]).not.toContain("llmsFullPreamble")
    expect(own[SITE]).toContain("llmsFullPreamble: ")
    for (const [path, content] of Object.entries(own)) await Bun.write(join(project, path), content)
    for (const path of [LINK, WORKFLOW, "packages/extra/package.json"]) {
      rmSync(join(project, path), { recursive: true })
    }
    const ownHonoPkg = readFileSync(join(project, "api/hono/package.json"), "utf8")
    await Bun.write(
      join(project, "api/hono/package.json"),
      ownHonoPkg.replace(/\s*"@packages\/extra": "workspace:\*",/, ""),
    )
    git(project, "rm", "-q", "--cached", SETTINGS)
    await Bun.write(join(project, SECRET), "a local secret\n")
    const secrets = [SECRET, SETTINGS].map((path) => git(project, "hash-object", path))
    // WHY: a file nobody can read, as the data folder of a container holds, fails any git add that reaches it
    chmodSync(join(project, SECRET), 0)
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "feat: tickets")

    for (const [path, content] of latest) await Bun.write(join(starter, path), content)
    await Bun.write(join(starter, INDEX), `${readFileSync(join(starter, INDEX), "utf8")}// new\n`)
    for (const path of [WORKFLOW, ".gitignore", ".tests/git.ts"]) {
      await Bun.write(join(starter, path), `${readFileSync(join(starter, path), "utf8")}# new\n`)
    }
    await Bun.write(
      join(starter, ".gitpickignore"),
      readFileSync(join(starter, ".gitpickignore"), "utf8").replace("\n.tests/\n", "\n"),
    )
    const starterPkg = readFileSync(join(starter, "package.json"), "utf8")
    await Bun.write(
      join(starter, "package.json"),
      starterPkg.replace('"scripts": {', '"scripts": { "a-new-script": "true",'),
    )
    await Bun.write(join(starter, "packages/extra/new.ts"), "export const isNew = true\n")
    await Bun.write(join(starter, TABLE), "export const file = 1\n")
    git(starter, "add", "-A")
    git(starter, "commit", "-q", "-m", "new")

    process.env.GIT_CONFIG_COUNT = "1"
    process.env.GIT_CONFIG_KEY_0 = `url.${starter}.insteadOf`
    process.env.GIT_CONFIG_VALUE_0 = "https://github.com/nrjdalal/zerostarter.git"
    const { error, out } = await capture(() => sync([project]))
    expect(error).toBe("")

    for (const [path, content] of Object.entries(own))
      expect(readFileSync(join(project, path), "utf8")).toBe(content)
    for (const path of [LINK, WORKFLOW, "packages/extra/new.ts", "packages/extra/package.json"]) {
      expect(existsSync(join(project, path))).toBe(false)
    }
    for (const path of [NOTICE, PAGING, REVIVED, ".tests/tmp.ts"]) {
      expect(readFileSync(join(project, path), "utf8")).toBe(
        readFileSync(join(starter, path), "utf8"),
      )
    }
    expect(readFileSync(join(project, NAVBAR), "utf8")).not.toContain("// old")
    const tables = readFileSync(join(project, "packages/db/src/schema/index.ts"), "utf8")
    expect(tables).toContain('export * from "@/schema/file"\nexport * from "@/schema/ticket"\n')
    expect(out).toContain(
      `Added new tables. Run bun run db:generate, then bun run db:migrate:\n  │  ${TABLE}\n`,
    )

    const report = out.slice(out.indexOf("Kept the files")).replaceAll(project, "<project>")
    expect(report.replace(/\b[0-9a-f]{40}\b/g, "<blob>"))
      .toBe(`Kept the files you changed or deleted. The starter has nothing new for these:
  │  .github/skills
  │  api/hono/src/routers/index.ts
  │  packages/extra/package.json
  ▲  Kept these as you left them, but the starter changed them as well, so your build may need a change from the new version. Each git diff shows what the starter changed:
  │  .github/workflows/auto-labeler.yml -> .zerostarter/latest/.github/workflows/auto-labeler.yml
  │    git -C "<project>" diff <blob> <blob>
  │  .gitignore -> .zerostarter/latest/.gitignore
  │    git -C "<project>" diff <blob> <blob>
  │  .tests/git.ts -> .zerostarter/latest/.tests/git.ts
  │    git -C "<project>" diff <blob> <blob>
  │  api/hono/src/index.ts -> .zerostarter/latest/api/hono/src/index.ts
  │    git -C "<project>" diff <blob> <blob>
  │  packages/extra/new.ts -> .zerostarter/latest/packages/extra/new.ts
  │
  └  Synced to the latest ZeroStarter. Check it with: bun run --cwd "<project>" check-types
`)
    for (const path of [WORKFLOW, ".gitignore", ".tests/git.ts", INDEX]) {
      expect(readFileSync(join(project, `.zerostarter/latest/${path}`), "utf8")).toBe(
        readFileSync(join(starter, path), "utf8"),
      )
    }
    expect(git(project, "status", "--porcelain")).not.toContain(".zerostarter")
    const stored = git(project, "cat-file", "--batch-all-objects", "--batch-check")
    for (const secret of secrets) expect(stored).not.toContain(secret)

    expect(
      Object.keys(JSON.parse(readFileSync(join(project, "package.json"), "utf8")).scripts)[0],
    ).toBe("a-new-script")
    const site = readFileSync(join(project, SITE), "utf8")
    // KEEP ORDER: the project as synced first, then with the text for /llms-full.txt in neither file
    const openings = [
      [site, "Acme sells tickets."],
      [site.replace(/^ {2}llmsFullPreamble: .*\n/m, ""), ""],
    ] as const
    const env = { ...process.env, SKIP_ENV_VALIDATION: "true" }
    const print = 'console.log((await import("@/lib/llms")).llmsFullPreamble)'
    for (const [content, opening] of openings) {
      await Bun.write(join(project, SITE), content)
      const checks = [
        ["bun", "fmt", "--check", "package.json", "api/hono/package.json"],
        ["bun", "run", "turbo", "run", "check-types"],
      ]
      for (const cmd of checks) {
        const run = Bun.spawnSync(cmd, { cwd: project })
        expect({ exitCode: run.exitCode, out: run.stdout.toString() }).toMatchObject({
          exitCode: 0,
        })
      }
      const text = Bun.spawnSync(["bun", "-e", print], { cwd: join(project, "web/next"), env })
      expect(text.stdout.toString(), text.stderr.toString()).toBe(`${opening}\n`)
    }
  }, 300_000)

  test("a file the owner kept gets a diff of the starter's change alone, and a file the starter removed is named", async () => {
    const NAVBAR = "web/next/src/components/common/navbar.tsx"
    const PAGE = "web/next/src/app/(console)/page [id].tsx"
    const SOURCE = "https://github.com/nrjdalal/zerostarter"
    const starter = tmpDir("sync-starter")
    git(starter, "init", "-q", "-b", "main")
    await ship(starter, {
      ".agents/skills/edited/SKILL.md": `---\nname: edited\nsource: ${SOURCE}\n---\n\nOld.\n`,
      ".agents/skills/untouched/SKILL.md": `---\nname: untouched\nsource: ${SOURCE}\n---\n\nOld.\n`,
      ".gitpickignore": "# PRESERVE_ON_SYNC - AGENTS.md, packages/db/drizzle/\n",
      "api/hono/package.json": '{ "name": "@api/hono", "portless": {} }\n',
      "edited.patch": "starter\n",
      [NAVBAR]:
        'const links = [\n  { href: "/docs", label: "Docs" },\n  { href: "/hire", label: "Hire" },\n]\n',
      "package.json": '{ "name": "zerostarter", "private": true }\n',
      "packages/db/drizzle/0001_old.sql": "select 1;\n",
      [PAGE]: "starter old\n\n\n\n\nend\n",
      "untouched.patch": "starter\n",
      "web/next/package.json": '{ "name": "@web/next", "portless": {} }\n',
    })
    const project = join(tmpDir("sync-project"), "acme")
    git(starter, "clone", "-q", starter, project)
    convertRepo(project, { name: "acme" })
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "ci(init): re-baseline as acme")
    const navbar = readFileSync(join(project, NAVBAR), "utf8")
    expect(navbar).not.toContain("/hire")
    await Bun.write(join(project, NAVBAR), `${navbar}// mine\n`)
    await Bun.write(join(project, PAGE), "starter old\n\n\n\n\nend\n// mine\n")
    await Bun.write(join(project, "edited.patch"), "mine\n")
    const skill = join(project, ".agents/skills/edited/SKILL.md")
    await Bun.write(skill, `${readFileSync(skill, "utf8")}Mine.\n`)
    // WHY: an earlier sync recorded this skill, which the owner made from a copy of a synced one
    const ledger = join(project, ".agents/skills/.sync.json")
    const { untouched, ...rest } = await Bun.file(ledger).json()
    await Bun.write(ledger, JSON.stringify({ ...rest, copied: untouched, untouched }))
    cpSync(join(project, ".agents/skills/untouched"), join(project, ".agents/skills/copied"), {
      recursive: true,
    })
    await Bun.write(join(project, "arrives.ts"), "// mine\n")
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "feat: mine")

    for (const path of [".agents", "edited.patch", "packages/db/drizzle", "untouched.patch"])
      rmSync(join(starter, path), { recursive: true })
    await ship(starter, {
      "arrives.ts": "starter new\n",
      [NAVBAR]:
        'const links = [\n  { href: "/docs", label: "Guides" },\n  { href: "/hire", label: "Hire" },\n]\n',
      [PAGE]: "starter new\n\n\n\n\nend\n",
    })
    process.env.GIT_CONFIG_COUNT = "1"
    process.env.GIT_CONFIG_KEY_0 = `url.${starter}.insteadOf`
    process.env.GIT_CONFIG_VALUE_0 = "https://github.com/nrjdalal/zerostarter.git"
    const { error, out } = await capture(() => sync([project]))
    expect(error).toBe("")

    const report = out.slice(out.indexOf("The starter has removed"))
    expect(report.replaceAll(project, "<project>").replace(/\b[0-9a-f]{40}\b/g, "<blob>"))
      .toStartWith(`The starter has removed these, and you have not changed them. Delete the ones you do not use:
  │  untouched.patch
  │  .agents/skills/untouched/SKILL.md
  ▲  Kept these as you left them, but the starter changed them as well, so your build may need a change from the new version. Each git diff shows what the starter changed:
  │  arrives.ts -> .zerostarter/latest/arrives.ts
  │  ${PAGE} -> .zerostarter/latest/${PAGE}
  │    git -C "<project>" diff <blob> <blob>
  │  ${NAVBAR} -> .zerostarter/latest/${NAVBAR}
  │    git -C "<project>" diff <blob> <blob>
`)
    const changed = [...report.matchAll(/ diff (\w{40}) (\w{40})/g)].map(
      ([, base = "", latest = ""]) =>
        git(project, "diff", base, latest)
          .split("\n")
          .filter((line) => /^[+-](?![+-]{2})/.test(line)),
    )
    expect(changed).toEqual([
      ["-starter old", "+starter new"],
      ['-  { href: "/docs", label: "Docs" },', '+  { href: "/docs", label: "Guides" },'],
    ])
    for (const path of ["edited.patch", "untouched.patch"])
      expect(existsSync(join(project, path))).toBe(true)
  })

  test.each([
    [
      "stays out of a folder the owner deleted",
      [".tests/api/a.test.ts", ".tests/b.test.ts"],
      false,
    ],
    ["arrives in a folder the owner deleted one file of", [".tests/api/a.test.ts"], true],
    ["arrives in a folder that held only a deleted file of the owner's", ["mine/a.md"], true],
  ])("a new starter file %s", async (_, deleted, arrives) => {
    const starter = tmpDir("sync-starter")
    git(starter, "init", "-q", "-b", "main")
    await ship(starter, {
      ".gitpickignore": "# PRESERVE_ON_SYNC - AGENTS.md\n",
      ".tests/api/a.test.ts": "a\n",
      ".tests/b.test.ts": "b\n",
      "api/hono/package.json": '{ "name": "@api/hono", "portless": {} }\n',
      "package.json": '{ "name": "zerostarter", "private": true }\n',
      "web/next/package.json": '{ "name": "@web/next", "portless": {} }\n',
    })
    const project = join(tmpDir("sync-project"), "acme")
    git(starter, "clone", "-q", starter, project)
    convertRepo(project, { name: "acme" })
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "ci(init): re-baseline as acme")
    await ship(project, { "mine/a.md": "mine\n" })
    git(project, "rm", "-q", ...deleted)
    git(project, "commit", "-q", "-m", "feat: mine")
    const file = `${deleted[0]?.split("/")[0]}/new.ts`
    await ship(starter, { [file]: "new\n", "new/new.ts": "new\n" })

    process.env.GIT_CONFIG_COUNT = "1"
    process.env.GIT_CONFIG_KEY_0 = `url.${starter}.insteadOf`
    process.env.GIT_CONFIG_VALUE_0 = "https://github.com/nrjdalal/zerostarter.git"
    const { error } = await capture(() => sync([project]))
    expect(error).toBe("")
    expect(existsSync(join(project, file))).toBe(arrives)
    expect(existsSync(join(project, "new/new.ts"))).toBe(true)
  })

  test.each([
    ["its install fails", { dependencies: { gone: "file:./gone" } }],
    ["its rollback fails", {}],
    ["Ctrl-C stops it", { scripts: { postinstall: "bun wait.ts" } }],
    ["Ctrl-C stops it in a terminal", { scripts: { postinstall: "bun wait.ts" } }],
  ])("a sync that stops halfway because %s says how to go back", async (reason, latest) => {
    const interrupted = "scripts" in latest
    const inTerminal = reason.endsWith("terminal")
    // WHY: Windows sends no Ctrl-C to a process group, and its terminal writes its own wrap codes
    if (interrupted && process.platform === "win32") return
    const starter = tmpDir("sync-starter")
    git(starter, "init", "-q", "-b", "main")
    await ship(starter, {
      ".gitpickignore": "# PRESERVE_ON_SYNC - AGENTS.md\n",
      "api/hono/package.json": '{ "name": "@api/hono", "portless": {} }\n',
      "package.json": '{ "name": "zerostarter", "private": true }\n',
      "web/next/package.json": '{ "name": "@web/next", "portless": {} }\n',
    })
    const project = join(tmpDir("sync-project"), "acme")
    git(starter, "clone", "-q", starter, project)
    convertRepo(project, { name: "acme" })
    git(project, "add", "-A")
    git(project, "commit", "-q", "-m", "ci(init): re-baseline as acme")
    await ship(starter, {
      "package.json": JSON.stringify({ name: "zerostarter", private: true, ...latest }),
      "wait.ts": 'await Bun.write("waiting", "")\nawait Bun.sleep(60_000)\n',
    })

    const lock = join(project, ".git/index.lock")
    if (Object.keys(latest).length === 0) writeFileSync(lock, "")
    let screen = ""
    const proc = Bun.spawn(
      [process.execPath, fromRoot("packages/cli/bin/index.ts"), "sync", project],
      {
        detached: interrupted,
        env: {
          ...process.env,
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: `url.${starter}.insteadOf`,
          GIT_CONFIG_VALUE_0: "https://github.com/nrjdalal/zerostarter.git",
        },
        stderr: "pipe",
        stdout: "pipe",
        ...(inTerminal && {
          terminal: {
            cols: 400,
            data: (_: Bun.Terminal, chunk: Uint8Array) => (screen += Buffer.from(chunk)),
          },
        }),
      },
    )
    if (interrupted) {
      while (!existsSync(join(project, "waiting"))) await Bun.sleep(50)
      if (inTerminal) proc.terminal?.write("\x03")
      else process.kill(-proc.pid, "SIGINT")
    }
    expect(await proc.exited).not.toBe(0)
    if (inTerminal) expect(screen.lastIndexOf("[?7h")).toBeGreaterThan(screen.lastIndexOf("[?7l"))
    const out = stripVTControlCharacters(screen || (await new Response(proc.stdout).text()))
    expect(git(project, "status", "--porcelain")).not.toBe("")
    expect(out).toContain(`Sync stopped before it finished, and ${project} holds the changes`)
    rmSync(lock, { force: true })
    for (const [, path = "", args = ""] of out.matchAll(/git -C "(.+)" (reset --hard|clean -fd)/g))
      git(path, ...args.split(" "))
    expect(git(project, "status", "--porcelain")).toBe("")
  })

  test.each([
    ["with no packages/db gets no table", ["packages/db"], "", false],
    ["with no index gets the table and no index", [`${SCHEMA}/index.ts`], "", true],
    ["whose generator is gone gets the table and is told to export it", [GENERATOR], "", true],
    [
      "with a table in a folder keeps its index",
      [],
      'export * from "@/schema/billing/invoice"\n',
      true,
    ],
  ])("a project %s", async (_, deleted, more, arrives) => {
    const starter = tmpDir("sync-starter")
    git(starter, "init", "-q", "-b", "main")
    await ship(starter, {
      ".gitpickignore": `# PRESERVE_ON_SYNC - packages/db/drizzle/, ${SCHEMA}/\n`,
      [`${SCHEMA}/auth.ts`]: "export const user = 1\n",
      [`${SCHEMA}/index.ts`]: 'export * from "@/schema/auth"\nexport * from "@/schema/waitlist"\n',
      [`${SCHEMA}/waitlist.ts`]: "export const waitlist = 1\n",
      "api/hono/package.json": '{ "name": "@api/hono", "portless": {} }\n',
      [GENERATOR]: `await Bun.write("${SCHEMA}/index.ts", 'export * from "@/schema/auth"')\n`,
      "package.json": '{ "name": "zerostarter", "private": true }\n',
      "packages/db/drizzle/0000_first.sql": "first\n",
      "web/next/package.json": '{ "name": "@web/next", "portless": {} }\n',
    })
    const project = join(tmpDir("sync-project"), "acme")
    git(starter, "clone", "-q", starter, project)
    git(project, "commit", "-q", "--allow-empty", "-m", "ci(init): re-baseline as acme")
    await ship(project, {
      [`${SCHEMA}/auth.ts`]: "export const user = 'mine'\n",
      [`${SCHEMA}/index.ts`]: `export * from "@/schema/auth"\n${more}`,
    })
    git(project, "rm", "-q", "-r", `${SCHEMA}/waitlist.ts`, ...deleted)
    git(project, "commit", "-q", "-m", "feat: mine")
    await ship(starter, {
      [`${SCHEMA}/auth.ts`]: "export const user = 2\n",
      [`${SCHEMA}/file.ts`]: "export const file = 1\n",
      [`${SCHEMA}/waitlist.ts`]: "export const waitlist = 2\n",
      "packages/db/drizzle/0001_file.sql": "file\n",
    })

    process.env.GIT_CONFIG_COUNT = "1"
    process.env.GIT_CONFIG_KEY_0 = `url.${starter}.insteadOf`
    process.env.GIT_CONFIG_VALUE_0 = "https://github.com/nrjdalal/zerostarter.git"
    const { error, out } = await capture(() => sync([project]))
    expect(error).toBe("")
    expect(git(project, "status", "--porcelain", "-uall", "--", "packages/db")).toBe(
      arrives ? `?? ${SCHEMA}/file.ts` : "",
    )
    expect(out.includes(`Added new tables. Export each one from ${SCHEMA}/index.ts`)).toBe(arrives)
  })

  test("a history it cannot read stops the sync before it writes anything", async () => {
    committedRepo()
    process.env.GIT_CONFIG_COUNT = "1"
    process.env.GIT_CONFIG_KEY_0 = `url.${join(dir, "no-such-starter")}.insteadOf`
    process.env.GIT_CONFIG_VALUE_0 = "https://github.com/nrjdalal/zerostarter.git"
    const { error } = await capture(() => sync([dir]))
    expect(error).toBe(
      "Could not read the starter's history from https://github.com/nrjdalal/zerostarter.git, so nothing was changed. Check your connection and sync again.",
    )
    expect(git(dir, "status", "--porcelain", "--ignored")).toBe("")
  })
})
