import { createHash } from "node:crypto"

import { $, Glob } from "bun"
import path, { normalize } from "pathe"

// Skill maintainer: the skills tables in .agents/skills/README.md duplicate each skill's own description, so they are GENERATED from .agents/skills/*/SKILL.md frontmatter instead of hand-kept. An older fork whose AGENTS.md still holds the tables keeps them filled too.
//   bun packages/scripts/src/skills-manager.ts            rewrite the tables from the skills (default)
//   bun packages/scripts/src/skills-manager.ts --check    fail on drift instead of writing (the pre-commit gate)
//   bun packages/scripts/src/skills-manager.ts --outdated fetch each skill's source upstream and report drift
// A skill's source is its provenance: a full github link it was inherited from (checked by --outdated), a bare tool name (vendored, re-run the tool), or local (authored here).

const ROOT = path.resolve(import.meta.dir, "../../..")
const SKILLS_DIR = path.join(ROOT, ".agents/skills")
const TABLE_FILES = [path.join(SKILLS_DIR, "README.md"), path.join(ROOT, "AGENTS.md")]
const UPSTREAM_REF = "main" // the branch the CLI scaffolds and syncs a fork from; a ledger entry may name its own

type Skill = {
  name: string
  description: string
  summary: string
  source: string
  dir: string
  file: string
}

// Parse the `---` frontmatter into a flat key->string map via real YAML, so a quoted value (a description with a colon must be quoted for strict parsers like GitHub's) is unwrapped, not read literally; fail loudly on an unquoted colon so a GitHub-unrenderable description never lands.
const frontmatter = (text: string): Record<string, string> => {
  const lines = text.split("\n")
  if (lines[0] !== "---") throw new Error("missing frontmatter")
  const end = lines.indexOf("---", 1)
  if (end === -1) throw new Error("unterminated frontmatter")
  for (const line of lines.slice(1, end)) {
    const m = line.match(/^([a-z0-9_-]+): (.*: .*)$/i)
    if (m && !/^["']/.test(m[2]!))
      throw new Error(
        `frontmatter "${m[1]}" has an unquoted colon; wrap the value in quotes, since strict YAML like GitHub's rejects it: ${line.trim()}`,
      )
  }
  const parsed = Bun.YAML.parse(lines.slice(1, end).join("\n"))
  const fm: Record<string, string> = {}
  if (parsed && typeof parsed === "object")
    for (const [k, v] of Object.entries(parsed)) if (typeof v === "string") fm[k] = v
  return fm
}

const summaryOf = (description: string) =>
  description.split(/\.\s+(?=Use\b|Triggers\b|Prefer\b)/)[0]!.replace(/\.?$/, ".")

// Vendored skills carry a bare tool name as their source; everything else (an owner/repo or `local`) is maintained here.
const isVendored = (source: string) => !source.includes("/") && source !== "local"

const readSkills = async (): Promise<Skill[]> => {
  const glob = new Glob("*/SKILL.md")
  const skills: Skill[] = []
  for await (const raw of glob.scan({ cwd: SKILLS_DIR })) {
    const rel = normalize(raw)
    const file = path.join(SKILLS_DIR, rel)
    const fm = frontmatter(await Bun.file(file).text())
    if (!fm.name || !fm.description || !fm.source)
      throw new Error(`${rel}: frontmatter needs name, description, and source`)
    skills.push({
      name: fm.name,
      description: fm.description,
      dir: rel.split("/")[0]!,
      file,
      source: fm.source,
      summary: summaryOf(fm.description),
    })
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name))
}

const table = (skills: Skill[], base: string) =>
  [
    "| Skill | Description |",
    "| --- | --- |",
    ...skills.map((s) => `| [${s.name}](${base}/${s.dir}/SKILL.md) | ${s.summary} |`),
  ].join("\n")

const region = (id: string) =>
  new RegExp(`(<!-- skills:${id} -->)[\\s\\S]*?(<!-- /skills:${id} -->)`)

// The files that hold both marker pairs; throws when none does, since the tables would have nowhere to go.
const tableFiles = async (): Promise<string[]> => {
  const files: string[] = []
  for (const file of TABLE_FILES) {
    const f = Bun.file(file)
    if (!(await f.exists())) continue
    const doc = await f.text()
    if (region("custom").test(doc) && region("vendored").test(doc)) files.push(file)
  }
  if (!files.length) throw new Error(".agents/skills/README.md is missing the skills-table markers")
  return files
}

const render = async (file: string): Promise<string> => {
  const skills = await readSkills()
  const base = path.relative(path.dirname(file), SKILLS_DIR) || "."
  const fill = (doc: string, id: string, body: string) =>
    doc.replace(region(id), `$1\n\n${body}\n\n$2`)
  let doc = await Bun.file(file).text()
  doc = fill(
    doc,
    "custom",
    table(
      skills.filter((s) => !isVendored(s.source)),
      base,
    ),
  )
  doc = fill(
    doc,
    "vendored",
    table(
      skills.filter((s) => isVendored(s.source)),
      base,
    ),
  )
  return format(doc)
}

// bun fmt owns the table-column alignment, so run the render through it, otherwise the compact output drifts from what pre-commit formats and the --check gate flip-flops.
const format = async (doc: string): Promise<string> => {
  const tmp = path.join(ROOT, ".skills.agents.tmp.md")
  try {
    await Bun.write(tmp, doc)
    await $`bun fmt ${tmp}`.quiet()
    return await Bun.file(tmp).text()
  } finally {
    await $`rm -f ${tmp}`.quiet()
  }
}

type LedgerEntry = { ref?: string; upstream: string; written: string }

const readLedger = async (): Promise<Record<string, LedgerEntry>> => {
  const file = Bun.file(path.join(SKILLS_DIR, ".sync.json"))
  if (!(await file.exists())) return {}
  try {
    return await file.json()
  } catch {
    return {}
  }
}

// Line-ending-normalized, matching the CLI: a Windows checkout must not read as drifted over CRLF alone.
const digest = (text: string) =>
  createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 12)

const outdated = async (): Promise<void> => {
  const skills = await readSkills()
  const ledger = await readLedger()
  for (const s of skills) {
    // `source` is a full github link on a fork, an `owner/repo` shorthand, a tool name, or `local`.
    const repo = s.source.replace(/^https?:\/\/github\.com\//, "").replace(/\/+$/, "")
    if (!repo.includes("/")) {
      console.log(
        `  ${s.name}: ${s.source === "local" ? "local, no upstream" : `vendored (${s.source})`}`,
      )
      continue
    }
    const entry = ledger[s.dir]
    // Sync records only the skills it wrote, so an untracked one is either customized here (sync keeps that version and stops tracking it) or predates the ledger.
    if (!entry) {
      console.log(`  ${s.name}: untracked (customized here, or synced before tracking existed)`)
      continue
    }
    // Compare against the ref the entry was synced from, so a fork on main is not told it is behind for every skill this repo's default branch is ahead on.
    const ref = entry.ref ?? UPSTREAM_REF
    const url = `https://raw.githubusercontent.com/${repo}/${ref}/.agents/skills/${s.dir}/SKILL.md`
    const res = await fetch(url)
    if (res.status === 404) {
      console.log(`  ${s.name}: not in ${s.source} (local-only or renamed upstream)`)
      continue
    }
    if (!res.ok) {
      console.log(`  ${s.name}: upstream fetch failed (HTTP ${res.status})`)
      continue
    }
    // Upstream moving is what "outdated" means; a local edit is separate news, since sync will keep that version rather than take the update.
    const behind = digest(await res.text()) !== entry.upstream
    const edited = digest(await Bun.file(s.file).text()) !== entry.written
    const suffix = edited ? ", edited here (sync keeps your version)" : ""
    console.log(`  ${s.name}: ${behind ? "DIFFERS from upstream" : "up to date"}${suffix}`)
  }
}

const arg = process.argv[2]
if (arg === "--outdated") {
  await outdated()
} else if (arg === "--check") {
  for (const file of await tableFiles()) {
    if ((await Bun.file(file).text()) !== (await render(file))) {
      console.error(
        `${path.relative(ROOT, file)} skills tables are stale. Run: bun packages/scripts/src/skills-manager.ts`,
      )
      process.exit(1)
    }
  }
  console.log("Skills tables are up to date.")
} else {
  for (const file of await tableFiles()) {
    await Bun.write(file, await render(file))
    console.log(`Wrote ${path.relative(ROOT, file)} skills tables.`)
  }
}
