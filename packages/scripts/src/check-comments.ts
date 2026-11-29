import { join } from "node:path"

import counts from "./comment-counts.json"

// A ratchet on comments: comment-counts.json holds each file's comment lines, and a count may only go down.
const SCANNED = /\.(?:js|jsonc|mjs|ts|tsx)$/

const SKIPPED = ["web/next/src/components/ui/"]

const DIRECTIVE =
  /^\s*(?:oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|\/\s*<reference)/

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

export const commentLines = (text: string): number => {
  const lines = new Set<number>()
  let at = 0
  while (at < text.length) {
    const char = text[at]
    const next = text[at + 1]
    if (char === "/" && next === "/") {
      const end = text.indexOf("\n", at)
      const stop = end === -1 ? text.length : end
      if (!DIRECTIVE.test(text.slice(at + 2, stop))) lines.add(lineAt(text, at))
      at = stop
    } else if (char === "/" && next === "*") {
      const close = text.indexOf("*/", at + 2)
      const stop = close === -1 ? text.length : close + 2
      const body = text.slice(at, stop)
      if (!LICENCE.test(body) && !DIRECTIVE.test(body.slice(2))) {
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
    const count = commentLines(await Bun.file(join(root, file)).text())
    if (count > 0) found[file] = count
  }
  return found
}

const lines = (count: number) => `${count} comment line${count === 1 ? "" : "s"}`

export const checkCounts = (
  found: Record<string, number>,
  allowed: Record<string, number>,
): string[] => {
  const problems: string[] = []
  for (const [file, count] of Object.entries(found)) {
    const limit = allowed[file] ?? 0
    if (count > limit) problems.push(`${file}: ${lines(count)}, ${limit} allowed`)
    else if (count < limit) {
      problems.push(
        `${file}: ${lines(count)}, ${limit} allowed: lower its entry in comment-counts.json`,
      )
    }
  }
  for (const file of Object.keys(allowed)) {
    if (!(file in found)) {
      problems.push(`${file}: has no comment lines left: drop its entry from comment-counts.json`)
    }
  }
  return problems.toSorted()
}

if (import.meta.main) {
  const tracked = new TextDecoder()
    .decode(Bun.spawnSync(["git", "ls-files"]).stdout)
    .split("\n")
    .filter(Boolean)
  const found = await scanFiles(process.cwd(), tracked)
  if (process.argv.includes("--write")) {
    const raised = Object.entries(found).filter(
      ([file, count]) => count > ((counts as Record<string, number>)[file] ?? 0),
    )
    if (raised.length > 0) {
      console.error(
        `comments: ${raised.map(([file]) => file).join(", ")} rose; a count only goes down`,
      )
      process.exit(1)
    }
    await Bun.write(
      join(process.cwd(), "packages/scripts/src/comment-counts.json"),
      `${JSON.stringify(found, null, 2)}\n`,
    )
    process.exit(0)
  }
  const problems = checkCounts(found, counts)
  for (const problem of problems) console.error(problem)
  process.exit(problems.length > 0 ? 1 : 0)
}
