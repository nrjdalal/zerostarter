import { parseSync } from "oxc-parser"
import { join } from "pathe"

const SCANNED = /\.(?:js|jsonc|mjs|ts|tsx)$/

const SKIP =
  /^(?:\s*([@#]__PURE__|\*?\s*@(?:jsx|type\b)|webpack[A-Z]|oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|\/\s*<reference)| (?:KEEP ORDER|WHY): \S)/

const LICENCE = /Apache License/

const lineAt = (text: string, to: number): number => text.slice(0, to).split("\n").length - 1

export const counted = (comment: string): boolean => {
  if (comment.startsWith("//")) return !SKIP.test(comment.slice(2))
  const skip = SKIP.exec(comment.slice(2, comment.endsWith("*/") ? -2 : undefined))
  return !LICENCE.test(comment) && !(skip && (skip[1] || !comment.includes("\n")))
}

export const commentSpans = (
  text: string,
  keep: (comment: string) => boolean = counted,
  path = "a.tsx",
): [number, number][] => {
  const json = /\.jsonc?$/.test(path)
  const { comments, errors } = parseSync(json ? "a.js" : path, json ? `[${text}\n]` : text, {
    lang: /\.m?js$/.test(path) ? "jsx" : undefined,
  })
  if (errors.length) throw new Error(`${path} does not parse: ${errors[0]!.message}`)
  return comments
    .map(({ end, start }): [number, number] => (json ? [start - 1, end - 1] : [start, end]))
    .filter(([from, to]) => !text.startsWith("#!", from) && keep(text.slice(from, to)))
}

export const commentLines = (text: string, path?: string): number => {
  const lines = new Set<number>()
  for (const [from, to] of commentSpans(text, counted, path)) {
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
    const count = commentLines(await Bun.file(join(root, file)).text(), file)
    if (count > 0) found[file] = count
  }
  return found
}

export const filesOver = (found: Record<string, number>, base: Record<string, number>): string[] =>
  Object.keys(found).filter((file) => found[file]! > (base[file] ?? 0))

const newComments = (text: string, base: string, path: string): number[] => {
  const old = commentSpans(base, counted, path).map(([from, to]) => base.slice(from, to))
  return commentSpans(text, counted, path)
    .filter(([from, to]) => {
      const at = old.indexOf(text.slice(from, to))
      if (at !== -1) old.splice(at, 1)
      return at === -1
    })
    .map(([from]) => lineAt(text, from) + 1)
}

const git = (root: string, args: string[]) => {
  const run = Bun.spawnSync(["git", "-C", root, ...args], { stderr: "ignore" })
  return run.exitCode === 0 ? new TextDecoder().decode(run.stdout).trim() : null
}

export const resolveBase = (root: string): string | null => {
  const tip = (ref: string, get: string[]) => {
    const at = () => git(root, ["rev-parse", "--verify", "-q", ref])
    return at() ?? (git(root, get) === null ? null : at())
  }
  const base =
    tip("origin/canary", ["fetch", "-q", "origin", "canary"]) ??
    tip("origin/HEAD", ["remote", "set-head", "origin", "--auto"])
  return base && (git(root, ["merge-base", "HEAD", base]) ?? base)
}

const LEDGER = ".agents/skills/.sync.json"

const takesSync = async (root: string, base: string): Promise<boolean> => {
  const ledger = Bun.file(join(root, LEDGER))
  if (!(await ledger.exists())) return false
  const old = git(root, ["show", `${base}:${LEDGER}`]) ?? ""
  const hashes = (await ledger.text()).match(/"[0-9a-f]{12}"/g) ?? []
  return hashes.some((hash) => !old.includes(hash))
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
    console.log("check-comments: no branch on origin to compare with, skipped")
    process.exit(0)
  }
  // WHY: a sync can bring files with comments the starter still holds, and no owner wrote those
  if (await takesSync(root, base)) {
    console.log(`check-comments: skipped, since this change takes a sync (new hashes in ${LEDGER})`)
    process.exit(0)
  }
  const tracked = (git(root, ["ls-files"]) ?? "").split("\n").filter(Boolean)
  const found = await scanFiles(root, tracked)
  const renames = renamedFiles(root, base)
  for (const file of filesOver(found, await baseCounts(root, Object.keys(found), base, renames))) {
    const old = git(root, ["show", `${base}:${renames[file] ?? file}`]) ?? ""
    for (const line of newComments(await Bun.file(join(root, file)).text(), old, file)) {
      console.error(
        `${file}:${line} is a new comment. Delete it, or mark it \`// WHY: <fact>\` when no name can say it.`,
      )
      process.exitCode = 1
    }
  }
}
