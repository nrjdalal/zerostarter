import { parseSync } from "oxc-parser"

const SKIP =
  /^(?:\s*(oxlint-|eslint-|@ts-|prettier-ignore|biome-ignore|#(?:end)?region|\/\s*<reference)| (?:KEEP ORDER|WHY): \S)/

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
