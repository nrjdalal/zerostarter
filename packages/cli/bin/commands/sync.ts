import { mkdirSync, mkdtempSync, renameSync } from "node:fs"
import { tmpdir } from "node:os"

import { features } from "@packages/config/site"
import { basename, dirname, join, resolve } from "pathe"

import { fixDangling, ownsMarketingFonts, rebrandPortlessFromRoot } from "@/convert"
import { parseForkLayout } from "@/fork-layout"
import { bunInstall, gitIsClean, gitRestore, requireCleanRepo, withRollback } from "@/git"
import { exists, findPackageJsons, read, readJson, remove, write, writeJson } from "@/io"
import { mergePatches, mergePkg } from "@/pkg"
import type { Pkg } from "@/pkg"
import {
  missingSkillTableMarkers,
  readGuide,
  reconcileForkGuideFromRoot,
  reconcileForkSkillsFromRoot,
  regenerateSkillTables,
  SKILLS_MANAGER,
  snapshotSkills,
} from "@/skills"
import type { GuideReconcile, SkillReconcile } from "@/skills"
import { run } from "@/spawn"

import { parseArgsOrExit } from "./_args"
import { ensureBun } from "./_bun"
import { intro, link, logStep, logWarn, note, orange, outro, withSpinner, yellow } from "./_prompt"

const STARTER = "https://github.com/nrjdalal/zerostarter.git"
const NAVBAR = "web/next/src/components/common/navbar.tsx"
const SCHEMA = "packages/db/src/schema/"
const COPIES = ".zerostarter/latest"
// WHY: the skills and the agent guide have a reconcile of their own
const FILES = [":!.agents/skills", ":!AGENTS.md", "."]

const helpMessage = `Usage:
  $ bunx zerostarter sync [dir] [options]

Re-baseline an existing fork (default .) on the latest ZeroStarter. It
updates the starter files you have not touched. A file you changed stays as it is, a file
you deleted stays deleted, and sync names each one. Your content, public/marketing,
branding, package.json identity, favicon, and any skill or AGENTS.md you have edited are
preserved. Requires a clean tree; lands as a reviewable diff you commit yourself.

Options:
  -h, --help     Display help`

// The skills tables list what this reconcile left in place, so regenerate them from the fork's own skills.
export const fillSkillTables = async (target: string): Promise<void> => {
  if (!(await regenerateSkillTables(target))) {
    logWarn(
      `Your fork has no ${SKILLS_MANAGER}, so the AGENTS.md skills tables were not updated.`,
      ["Restore it from the starter, then run:", `bun ${SKILLS_MANAGER}`],
    )
  }

  if (missingSkillTableMarkers(target)) {
    logWarn(
      "Your AGENTS.md has no skills-table markers, so the pre-commit hook that fills them fails.",
      [
        "Add these two pairs under a ## Skills heading, then commit:",
        "<!-- skills:custom -->  <!-- /skills:custom -->",
        "<!-- skills:vendored -->  <!-- /skills:vendored -->",
      ],
    )
  }
}

export const addMissingFeatures = (target: string): string[] => {
  const path = join(target, "packages/config/src/site.ts")
  if (!exists(path)) return []
  const src = read(path)
  const decl = [...src.matchAll(/^export const features(?::[^=]*)? = \{[^}]*\}/gm)].at(-1)
  if (!decl) return []
  const props = decl[0].replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")
  const missing = Object.entries(features).filter(
    ([key]) => !new RegExp(`(?<![\\w-])${key}["']?\\s*:`).test(props),
  )
  if (missing.length === 0) return []
  const lines = missing.map(([key, value]) => `\n  ${key}: ${value},`).join("")
  write(path, src.slice(0, decl.index) + src.slice(decl.index).replace("{", (open) => open + lines))
  return missing.map(([key]) => key)
}

// Name what the reconcile left alone or took on a guess, so the sync lands as a reviewable diff rather than a silent overwrite.
export const reportReconcile = (skills: SkillReconcile, guide: GuideReconcile): void => {
  const skillFiles = (names: string[]) => names.map((name) => `.agents/skills/${name}/SKILL.md`)
  const plural = (names: string[]) => (names.length === 1 ? "" : "s")

  if (skills.forkOwned.length > 0) {
    logStep(
      `Left ${skills.forkOwned.length} skill${plural(skills.forkOwned)} you own untouched:`,
      skillFiles(skills.forkOwned),
    )
  }

  if (skills.customized.length > 0) {
    logWarn(
      `Kept your edits to ${skills.customized.length} skill${plural(skills.customized)}, so they did not take the update:`,
      skillFiles(skills.customized),
    )
    logStep("To take upstream's version instead, delete the skill directory and sync again.")
  }

  if (guide === "customized") {
    logStep(
      "Kept your text in AGENTS.md, which you have edited. Sync writes only its generated skills tables. To take the starter's version instead, delete it, commit that on its own, and sync again.",
    )
  }
  // A guide with no sync record that is not the stub an older CLI wrote is the fork's own work, so it is never replaced on a guess.
  if (guide === "forkOwned") {
    logStep(
      "Kept your AGENTS.md. The starter now ships its full agent guide; to take it, delete AGENTS.md, commit that on its own, and sync again.",
    )
  }

  // A fork synced before the CLI started recording what it wrote has nothing to compare against, so these took the update on a guess. Naming them is the difference between a reviewable diff and a silent loss.
  if (skills.unverified.length > 0) {
    logWarn(
      `Updated ${skills.unverified.length} skill${plural(skills.unverified)} with no sync record, so any edits of yours are in the diff rather than the file:`,
      skillFiles(skills.unverified),
    )
    logStep(
      "Restore any with: git restore --source=HEAD -- .agents/skills/<name>/SKILL.md. Later syncs track them.",
    )
  }
}

// WHY: a version is "<path> <blob>", since the same content at another path is another file
const rawEntries = async (cwd: string, command: string, ...rest: string[]) => {
  const raw = ["--no-abbrev", "--no-renames", "--raw", "-z"]
  const out = await run("git", [command, ...raw, ...rest], cwd)
  return [...out.matchAll(/:\d+ \d+ (\w+) (\w+) [A-Z]\0([^\0]+)/g)].map(
    ([, before, after, path = ""]) => ({
      after: `${path} ${after}`,
      before: `${path} ${before}`,
      path,
    }),
  )
}

export const sync = async (argv: string[]) => {
  const { positionals, values } = parseArgsOrExit(helpMessage, {
    allowPositionals: true,
    args: argv,
    options: { help: { short: "h", type: "boolean" } },
  })

  if (values.help) {
    console.log(helpMessage)
    return
  }

  await ensureBun()

  const target = resolve(positionals[0] ?? ".")

  await requireCleanRepo(
    target,
    `No git repository in ${target}. Run sync inside an existing fork.`,
    "Working tree has uncommitted changes. Commit or stash them first so the sync lands as a reviewable diff.",
  )

  intro(link("https://zerostarter.dev"))

  const rootPkg = join(target, "package.json")
  // Snapshot every workspace manifest before the overlay overwrites them (web/next + api/hono carry the deps).
  const forkPkgs = new Map(findPackageJsons(target).map((p) => [p, readJson<Pkg>(p)]))

  // Read the starter's history and its fork boundary before the overlay, so a fetch error aborts before mutating the fork.
  const history = mkdtempSync(join(tmpdir(), "zerostarter-"))
  let unfinished = false
  process.once("SIGINT", () => process.exit(130))
  process.once("exit", () => {
    remove(history)
    if (!unfinished) return
    logWarn(
      `Sync stopped before it finished, and ${target} holds the changes it made so far. To go back to your last commit, then sync again:`,
      [`git -C "${target}" reset --hard`, `git -C "${target}" clean -fd`],
    )
  })
  const shipped = new Set<string>()
  let ignore = ""
  try {
    await withSpinner("Reading the starter's history", "Read the starter's history", () =>
      run("git", ["clone", "-q", "--bare", "--single-branch", "-b", "main", STARTER, history]),
    )
    ignore = await run("git", ["show", "main:.gitpickignore"], history)
    for (const { after } of await rawEntries(history, "log", "-m", "--format=", "main")) {
      shipped.add(after)
    }
    // WHY: init strips the /hire entry, so a fork's untouched navbar matches no version the starter shipped
    for (const { after } of await rawEntries(history, "log", "--format=", "main", "--", NAVBAR)) {
      const blob = after.slice(NAVBAR.length + 1)
      if (/^0+$/.test(blob)) continue
      write(join(history, NAVBAR), await run("git", ["cat-file", "blob", blob], history))
      fixDangling(history)
      const stripped = await run("git", ["hash-object", "--", NAVBAR], history)
      shipped.add(`${NAVBAR} ${stripped.trim()}`)
    }
  } catch {
    throw new Error(
      `Could not read the starter's history from ${STARTER}, so nothing was changed. Check your connection and sync again.`,
    )
  }
  const { excludes, preserve } = parseForkLayout(ignore)
  if (preserve.length === 0) {
    logWarn("No PRESERVE_ON_SYNC directive found; fork-owned files may be overwritten.")
  }

  if ((await run("git", ["rev-parse", "--is-shallow-repository"], target)).trim() === "true") {
    logWarn(
      "This clone is shallow, so a starter file you deleted before its first commit comes back.",
      ["To keep such a file deleted, drop this sync, run git fetch --unshallow, and sync again."],
    )
  }

  // Both read the fork as it stands, because the overlay overwrites the evidence: a marketing fonts module here now is the fork's own (that path is fork-excluded, so the overlay never supplies one), and the skills snapshot is how reconcile tells a customized skill from a pristine one.
  const forkOwnsMarketingFonts = ownsMarketingFonts(target)
  const skillsBefore = snapshotSkills(target)
  const guideBefore = readGuide(target)
  const { added, changedToo, guide, kept, patches, removed, skills, tables } = await withRollback(
    target,
    yellow("Sync failed; rolled the working tree back to your last commit."),
    async () => {
      // WHY: a clone that init converted also holds the starter's own deletions, all before its last init commit
      const init = "--grep=^ci\\((re)?init\\): re-baseline as "
      const since = (await run("git", ["log", "-1", "-E", "--format=%H", init], target)).trim()
      const range = since ? `${since}..HEAD` : "HEAD"
      const deletions = await rawEntries(target, "log", "--format=", "--diff-filter=D", range)
      const wasDeleted = new Set(deletions.map(({ path }) => path))
      const shippedPaths = new Set(
        [...shipped].map((version) => version.slice(0, version.lastIndexOf(" "))),
      )
      const starterDeletions = [...wasDeleted].filter((path) => shippedPaths.has(path))

      const tracked = new Set((await run("git", ["ls-files", "-z"], target)).split("\0"))
      const tree = await run("git", ["ls-tree", "-r", "-z", "--name-only", "main"], history)
      const starterFiles = new Set(tree.split("\0"))
      const untracked = [...starterFiles].filter((path) => path && !tracked.has(path))
      const exclude = (path: string) => `:(exclude,literal)${path}`
      const own = preserve.map(exclude)
      const index = await run("git", ["ls-files", "-s", "-z", "--", ...FILES, ...own], target)
      const untouched = [...index.matchAll(/ (\w+) 0\t([^\0]+)/g)]
        .filter(([, blob, path = ""]) => shipped.has(`${path} ${blob}`))
        .map(([, , path = ""]) => path)
      const removed = untouched.filter((path) => !starterFiles.has(path))
      // WHY: the tree is clean, so these are files the fork's git ignores, and no commit holds a copy
      const local = new Set(untracked.filter((path) => exists(join(target, path))))
      const skipped = [".gitpickignore", ...excludes, ...local].map(exclude)
      const checkout = ["checkout", "-q", "-f", "main", "--", ".", ...skipped]
      unfinished = true
      await run("git", ["--git-dir", history, "--work-tree", target, ...checkout], target)
      // Reconcile files the overlay re-added that mix shared + author-only code (fonts.ts, navbar).
      fixDangling(target, forkOwnsMarketingFonts)
      const deletedPkgs = [...wasDeleted]
        .map((path) => join(target, path))
        .filter((path) => basename(path) === "package.json" && exists(path) && !forkPkgs.has(path))
      const deletedNames = deletedPkgs.map((path) => readJson<Pkg>(path).name ?? "")
      for (const [path, forkPkg] of forkPkgs) {
        if (!exists(path)) continue
        const starterPkg = readJson<Pkg>(path)
        if (JSON.stringify(starterPkg) === JSON.stringify(forkPkg)) continue
        // WHY: bun install stops at a dependency on a workspace the owner deleted
        for (const name of deletedNames) {
          delete starterPkg.dependencies?.[name]
          delete starterPkg.devDependencies?.[name]
        }
        writeJson(path, mergePkg(forkPkg, starterPkg, path === rootPkg))
      }
      // Those merges carry the starter's portless dev-URL names back in, so re-apply the fork's; otherwise a synced fork serves zerostarter.localhost again and collides with every other fork on the machine.
      rebrandPortlessFromRoot(target)
      // The guide the overlay just supplied, read now because the restore below puts the fork's own back: AGENTS.md is a PRESERVE_ON_SYNC path so that a CLI older than this one never overwrites a fork's guide.
      const guideUpstream = readGuide(target)
      await gitRestore(target, preserve)

      // WHY: the restore also drops a table the starter added since, which the synced code reads
      const newTables = untracked.filter((path) => path.startsWith(SCHEMA) && !local.has(path))
      if (newTables.length > 0) {
        const add = ["checkout", "-q", "main", "--", ...newTables]
        await run("git", ["--git-dir", history, "--work-tree", target, ...add], target)
      }

      const versions = await rawEntries(target, "log", "--format=")
      const held = new Set(versions.map(({ after }) => after))
      // WHY: git's index hashes a link as a link, where hash-object follows it
      await run("git", ["add", "-u"], target)
      // WHY: these go in by name, since a wider add reads and stores the files the fork's git ignores
      const arrivals = untracked.filter((path) => !local.has(path) && exists(join(target, path)))
      const list = join(history, "arrivals")
      write(list, arrivals.join("\0"))
      await run(
        "git",
        ["--literal-pathspecs", "add", "-f", `--pathspec-from-file=${list}`, "--pathspec-file-nul"],
        target,
      )
      const changes = await rawEntries(target, "diff", "--cached", "HEAD", "--", ...FILES)
      await run("git", ["reset", "-q"], target)

      remove(join(target, COPIES))
      const kept: string[] = []
      const changedToo: string[] = []
      for (const { after, before, path } of changes) {
        const arrived = / 0+$/.test(before)
        const inDeletedPkg = deletedPkgs.some((pkg) =>
          join(target, path).startsWith(dirname(pkg) + "/"),
        )
        // WHY: the owner deleted the starter's files there and left none, so a file the starter adds stays out
        const inDeletedFolder = [...path.matchAll(/\//g)].some(({ index }) => {
          const inside = (other: string) => other.startsWith(path.slice(0, index + 1))
          return starterDeletions.some(inside) && ![...tracked].some(inside)
        })
        const deleted = wasDeleted.has(path) || inDeletedPkg || inDeletedFolder
        if (arrived ? !deleted : shipped.has(before)) continue
        if (!arrived && basename(path) === "package.json") continue
        if (/ 0+$/.test(after) || held.has(after)) {
          kept.push(path)
          remove(join(target, path))
        } else {
          changedToo.push(`${path} -> ${COPIES}/${path}`)
          // WHY: a deletion counts as a version too, and has no blob to compare
          const base = versions.find(
            (v) => v.path === path && shipped.has(v.after) && !/ 0+$/.test(v.after),
          )
          if (base) {
            const blobs = [base.after, after].map((version) => version.slice(path.length + 1))
            changedToo.push(`  git -C "${target}" diff ${blobs.join(" ")}`)
          }
          mkdirSync(dirname(join(target, COPIES, path)), { recursive: true })
          renameSync(join(target, path), join(target, COPIES, path))
          write(join(target, dirname(COPIES), ".gitignore"), "*\n")
        }
        if (!arrived) await run("git", ["checkout", "HEAD", "--", `:(literal)${path}`], target)
      }

      // WHY: the overlay brings back a patch file the owner deleted, and only now is it gone again
      const pkg = readJson<Pkg>(rootPkg)
      const patches = mergePatches(forkPkgs.get(rootPkg) ?? {}, pkg, {
        hasFile: (path) => exists(join(target, path)),
        untouched,
      })
      if (pkg.patchedDependencies) {
        writeJson(rootPkg, { ...pkg, patchedDependencies: patches.lines })
      }

      const added = addMissingFeatures(target)
      if (added.length > 0)
        logStep(`Added new feature flags to packages/config/src/site.ts: ${added.join(", ")}`)
      const guide = reconcileForkGuideFromRoot(target, {
        before: guideBefore,
        upstream: guideUpstream,
      })
      // Rebrand the overlaid skills to the fork: the overlay re-added upstream SKILL.md files naming "zerostarter", so re-run init's reconcile, sourcing the fork name from the just-restored root package.json. The snapshot restores every skill the fork owns or has customized.
      const skills = reconcileForkSkillsFromRoot(target, skillsBefore)
      for (const name of skills.adopted) {
        const path = `.agents/skills/${name}/SKILL.md`
        const once = [...shipped].some((version) => version.startsWith(`${path} `))
        if (once && !starterFiles.has(path) && !skills.unverified.includes(name)) removed.push(path)
      }
      const tables = newTables.filter((path) => exists(join(target, path)))
      return { added, changedToo, guide, kept, patches, removed, skills, tables }
    },
  ).catch(async (err) => {
    unfinished = !(await gitIsClean(target))
    throw err
  })

  logStep("Overlaid the latest ZeroStarter (content, public/marketing, and branding preserved)")

  let exported = false
  try {
    await bunInstall(target)

    const index = join(target, SCHEMA, "index.ts")
    if (tables.length > 0 && exists(index)) {
      const before = read(index)
      exported = await run("bun", ["packages/scripts/src/sync-schema.ts"], target).then(
        () => true,
        () => false,
      )
      // WHY: a table whose export is lost gets a DROP TABLE from the next db:generate, and a project's own script can know only the files right in the folder
      if (before.split(/\r?\n/).some((line) => line && !read(index).includes(line))) {
        write(index, before)
        exported = false
      }
    }

    // WHY: a merge puts the starter's new scripts and dependencies after the fork's own, and the fork's formatter sorts them
    const merged = await rawEntries(target, "diff", "HEAD", "--", ":(glob)**/package.json")
    if (merged.length > 0)
      await run("bun", ["fmt", ...merged.map(({ path }) => path)], target).catch(() => "")

    // WHY: new flags land above the fork's own, and its lint sorts them; an error it cannot fix is the fork's own
    if (added.length > 0)
      await run("bunx", ["--bun", "oxlint", "--fix", "packages/config/src/site.ts"], target).catch(
        () => "",
      )

    await fillSkillTables(target)

    reportReconcile(skills, guide)

    note(
      [
        "The starter files you had not touched were updated; your own files, content, public/marketing, branding, skills and agent guide were preserved.",
        yellow(`Review the diff and commit: git -C "${target}" status`),
      ].join("\n"),
      "Review the changes",
    )
  } finally {
    if (tables.length > 0) {
      const first = exported ? "Run" : `Export each one from ${SCHEMA}index.ts, then run`
      logStep(`Added new tables. ${first} bun run db:generate, then bun run db:migrate:`, tables)
    }
    if (removed.length > 0) {
      logStep(
        "The starter has removed these, and you have not changed them. Delete the ones you do not use:",
        removed.map((path) =>
          Object.values(patches.lines ?? {}).includes(path)
            ? `${path} (and its line in patchedDependencies)`
            : path,
        ),
      )
    }
    if (patches.kept.length > 0) {
      logStep(
        "Kept your own patchedDependencies lines where the starter has another patch:",
        patches.kept,
      )
    }
    if (patches.leftOut.length > 0) {
      logStep(
        "Left these lines out of patchedDependencies, since your project has no such patch file:",
        patches.leftOut,
      )
    }
    if (kept.length > 0) {
      logStep("Kept the files you changed or deleted. The starter has nothing new for these:", kept)
    }
    if (changedToo.length > 0) {
      logWarn(
        "Kept these as you left them, but the starter changed them as well, so your build may need a change from the new version. Each git diff shows what the starter changed:",
        changedToo,
      )
    }
  }
  unfinished = false
  outro(
    `${orange("Synced to the latest ZeroStarter.")} Check it with: bun run --cwd "${target}" check-types`,
  )
}
