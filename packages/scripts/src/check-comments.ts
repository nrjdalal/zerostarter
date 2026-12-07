import { join } from "node:path"

const SCANNED = /\.(?:js|jsonc|mjs|ts|tsx)$/

const SKIPPED = ["web/next/src/components/ui/", "web/start/src/routeTree.gen.ts"]

const DIRECTIVE =
  /^\s*(?:oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|\/\s*<reference)/

const LICENCE = /Apache License/

const WHY = /^ WHY: \S/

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

export const commentLines = (text: string): number => {
  const lines = new Set<number>()
  let at = 0
  while (at < text.length) {
    const char = text[at]
    const next = text[at + 1]
    if (char === "/" && next === "/") {
      const end = text.indexOf("\n", at)
      const stop = end === -1 ? text.length : end
      const body = text.slice(at + 2, stop)
      if (!DIRECTIVE.test(body) && !WHY.test(body)) lines.add(lineAt(text, at))
      at = stop
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2)
      const stop = close === -1 ? text.length : close + 2
      const body = text.slice(at, stop)
      if (
        !LICENCE.test(body) &&
        !DIRECTIVE.test(body.slice(2)) &&
        !(WHY.test(body.slice(2, close === -1 ? undefined : -2)) && !body.includes("\n"))
      ) {
        const first = lineAt(text, at)
        for (let line = first; line < first + body.split("\n").length; line++) lines.add(line)
      }
      at = stop
    } else if (char === '"' || char === "'") at = skipString(text, at)
    else if (char === "`") at = skipTemplate(text, at)
    else at += char === "\\" ? 2 : 1
  }
  return lines.size
}

export const scanFiles = async (root: string, files: string[]): Promise<Record<string, number>> => {
  const found: Record<string, number> = {}
  for (const file of files.toSorted()) {
    if (!SCANNED.test(file) || SKIPPED.some((path) => file.startsWith(path))) continue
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

export const resolveBase = (root: string): string | null => {
  if (git(root, ["rev-parse", "--verify", "-q", "origin/canary"]) === null) {
    git(root, ["fetch", "-q", "origin", "canary"])
  }
  const tip = git(root, ["rev-parse", "--verify", "-q", "origin/canary"])
  if (tip === null) return null
  return git(root, ["merge-base", "HEAD", "origin/canary"]) ?? tip
}

export const sourceFiles = (root: string, ref: string): Record<string, string> => {
  const sources: Record<string, string> = {}
  const diff = git(root, ["diff", "-M", "--find-copies-harder", "--name-status", ref]) ?? ""
  for (const line of diff.split("\n")) {
    const [status, from, to] = line.split("\t")
    if (status && /^(?:R|C100)/.test(status) && from && to) sources[to] = from
  }
  return sources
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
    await baseCounts(root, Object.keys(found), base, sourceFiles(root, base)),
  )
  for (const problem of problems) console.error(problem)
  process.exit(problems.length > 0 ? 1 : 0)
}
