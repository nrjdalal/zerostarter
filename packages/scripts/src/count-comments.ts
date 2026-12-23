import { join } from "pathe"

import { commentLines } from "./check-comments"

const SCANNED = /\.(?:js|jsonc|mjs|ts|tsx)$/

export const scanFiles = async (root: string, files: string[]): Promise<Record<string, number>> => {
  const found: Record<string, number> = {}
  for (const file of files.toSorted()) {
    if (!SCANNED.test(file)) continue
    if (!(await Bun.file(join(root, file)).exists())) continue
    const count = commentLines(await Bun.file(join(root, file)).text(), file)
    if (count > 0) found[file] = count
  }
  return found
}

const lines = (count: number) => `${count} comment line${count === 1 ? "" : "s"}`

export const checkCounts = (
  found: Record<string, number>,
  base: Record<string, number>,
): string[] =>
  Object.entries(found)
    .filter(([file, count]) => count > (base[file] ?? 0))
    .map(([file, count]) => `${file}: ${lines(count)}, ${base[file] ?? 0} on canary`)
    .toSorted()

const git = (root: string, args: string[]) => {
  const run = Bun.spawnSync(["git", "-C", root, ...args], { stderr: "ignore" })
  return run.exitCode === 0 ? new TextDecoder().decode(run.stdout).trim() : null
}

export const resolveBase = (root: string): string | null => {
  if (git(root, ["rev-parse", "--verify", "-q", "origin/canary"]) === null) {
    git(root, ["fetch", "-q", "origin", "canary"])
  }
  const tip = git(root, ["rev-parse", "--verify", "-q", "origin/canary"])
  if (tip === null) return null
  return git(root, ["merge-base", "HEAD", "origin/canary"]) ?? tip
}

export const renamedFiles = (root: string, ref: string): Record<string, string> => {
  const renames: Record<string, string> = {}
  for (const line of (git(root, ["diff", "-M", "--name-status", ref]) ?? "").split("\n")) {
    const [status, from, to] = line.split("\t")
    if (status?.startsWith("R") && from && to) renames[to] = from
  }
  return renames
}

export const baseCounts = async (
  root: string,
  files: string[],
  ref: string,
  renames: Record<string, string> = {},
): Promise<Record<string, number>> => {
  const sha = git(root, ["rev-parse", ref]) ?? ref
  const reader = await Bun.file(join(import.meta.dir, "check-comments.ts")).text()
  const script = Bun.hash(reader).toString(36)
  const cache = join(root, ".generated", `comment-counts-${sha}-${script}.json`)
  const known: Record<string, number> = (await Bun.file(cache).exists())
    ? await Bun.file(cache).json()
    : {}
  let added = false
  const counts: Record<string, number> = {}
  for (const file of files) {
    const from = renames[file] ?? file
    if (!(from in known)) {
      known[from] = commentLines(git(root, ["show", `${sha}:${from}`]) ?? "", from)
      added = true
    }
    counts[file] = known[from] ?? 0
  }
  if (added) await Bun.write(cache, JSON.stringify(known))
  return counts
}

if (import.meta.main) {
  const root = process.cwd()
  const base = resolveBase(root)
  if (base === null) {
    console.log("count-comments: no origin/canary to compare with, skipped")
    process.exit(0)
  }
  const tracked = (git(root, ["ls-files"]) ?? "").split("\n").filter(Boolean)
  const found = await scanFiles(root, tracked)
  const problems = checkCounts(
    found,
    await baseCounts(root, Object.keys(found), base, renamedFiles(root, base)),
  )
  for (const problem of problems) console.error(problem)
  if (problems.length > 0) {
    console.error(
      "count-comments: delete each new comment, or write a local why as // WHY: <fact>. Check with bun packages/scripts/src/count-comments.ts",
    )
    process.exit(1)
  }
}
