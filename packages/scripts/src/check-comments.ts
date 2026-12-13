import { join } from "pathe"

const SCANNED = /\.(?:js|jsonc|mjs|ts|tsx)$/

const SKIP =
  /^(?:\s*(oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|\/\s*<reference)| (?:KEEP ORDER|WHY): \S)/

const LICENCE = /Apache License/

const skipString = (text: string, from: number): number => {
  const quote = text[from]
  let at = from + 1
  while (at < text.length && text[at] !== quote && text[at] !== "\n")
    at += text[at] === "\\" ? 2 : 1
  return at + 1
}

const skipTemplate = (text: string, from: number): number => {
  let at = from + 1
  let depth = 0
  while (at < text.length) {
    const char = text[at]
    if (char === "\\") at += 2
    else if (char === "$" && text[at + 1] === "{") {
      depth++
      at += 2
    } else if (char === "}" && depth > 0) {
      depth--
      at++
    } else if (char === "`" && depth === 0) return at + 1
    else at++
  }
  return at
}

const lineAt = (text: string, to: number): number => text.slice(0, to).split("\n").length - 1

export const counted = (comment: string): boolean => {
  if (comment.startsWith("//")) return !SKIP.test(comment.slice(2))
  const skip = SKIP.exec(comment.slice(2, comment.endsWith("*/") ? -2 : undefined))
  return !LICENCE.test(comment) && !(skip && (skip[1] || !comment.includes("\n")))
}

export const commentSpans = (
  text: string,
  keep: (comment: string) => boolean = counted,
): [number, number][] => {
  const spans: [number, number][] = []
  let at = 0
  while (at < text.length) {
    const char = text[at]
    const next = text[at + 1]
    if (char === "/" && next === "/") {
      const end = text.indexOf("\n", at)
      const stop = end === -1 ? text.length : end
      if (keep(text.slice(at, stop))) spans.push([at, stop])
      at = stop
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2)
      const stop = close === -1 ? text.length : close + 2
      if (keep(text.slice(at, stop))) spans.push([at, stop])
      at = stop
    } else if (char === '"' || char === "'") at = skipString(text, at)
    else if (char === "`") at = skipTemplate(text, at)
    else at += char === "\\" ? 2 : 1
  }
  return spans
}

export const commentLines = (text: string): number => {
  const lines = new Set<number>()
  for (const [from, to] of commentSpans(text)) {
    const first = lineAt(text, from)
    for (let line = first; line <= lineAt(text, to); line++) lines.add(line)
  }
  return lines.size
}

export const scanFiles = async (root: string, files: string[]): Promise<Record<string, number>> => {
  const found: Record<string, number> = {}
  for (const file of files.toSorted()) {
    if (!SCANNED.test(file)) continue
    if (!(await Bun.file(join(root, file)).exists())) continue
    const count = commentLines(await Bun.file(join(root, file)).text())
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

export const isStarter = (root: string): Promise<boolean> =>
  Bun.file(join(root, ".gitpickignore")).exists()

export const resolveBase = (root: string): null | string => {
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
  const script = Bun.hash(await Bun.file(import.meta.path).text()).toString(36)
  const cache = join(root, ".generated", `comment-counts-${sha}-${script}.json`)
  const known: Record<string, number> = (await Bun.file(cache).exists())
    ? await Bun.file(cache).json()
    : {}
  let added = false
  const counts: Record<string, number> = {}
  for (const file of files) {
    const from = renames[file] ?? file
    if (!(from in known)) {
      known[from] = commentLines(git(root, ["show", `${sha}:${from}`]) ?? "")
      added = true
    }
    counts[file] = known[from] ?? 0
  }
  if (added) await Bun.write(cache, JSON.stringify(known))
  return counts
}

if (import.meta.main) {
  const root = process.cwd()
  if (!(await isStarter(root))) {
    console.log("check-comments: no .gitpickignore, so this is a fork, skipped")
    process.exit(0)
  }
  const base = resolveBase(root)
  if (base === null) {
    console.log("check-comments: no origin/canary to compare with, skipped")
    process.exit(0)
  }
  const tracked = (git(root, ["ls-files"]) ?? "").split("\n").filter(Boolean)
  const found = await scanFiles(root, tracked)
  const problems = checkCounts(
    found,
    await baseCounts(root, Object.keys(found), base, renamedFiles(root, base)),
  )
  for (const problem of problems) console.error(problem)
  process.exit(problems.length > 0 ? 1 : 0)
}
