import { join } from "pathe"

import { CHANGELOG_PATH } from "./changelog-manager"
import { commentSpans } from "./check-comments"

export type Citation = { citation: string; line: number; path: string }

const CODE = /\.(?:js|json|jsonc|mjs|ts|tsx)$/
const CSS = /\.css$/
const HASH = /(?:^|\/)(?:Dockerfile|\.\w*ignore|\.env\.example)$|\.(?:sh|toml|ya?ml)$/
const PROSE = /\.mdx?$/
const NOTES = ".github/notes/"
const CITATION = /(?:[\w.-]+\/[\w.-]+|(?<!&))#\d+(?![\w-])/g
const CODE_SPAN = /^ *(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\1|`[^`\n]*`/gm
const CSS_COMMENT = /\/\*[\s\S]*?\*\//g
const HASH_COMMENT = /(?<=^|\s)#.*$/gm

const blank = (text: string) => text.replace(/[^\n]/g, " ")

const keepOnly = (text: string, spans: [number, number][]): string => {
  let prose = ""
  let at = 0
  for (const [from, to] of spans) {
    prose += blank(text.slice(at, from)) + text.slice(from, to)
    at = to
  }
  return prose + blank(text.slice(at))
}

const matched = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((match): [number, number] => [
    match.index,
    match.index + match[0].length,
  ])

const proseOf = (path: string, text: string): string => {
  if (PROSE.test(path)) return text.replace(CODE_SPAN, blank)
  if (HASH.test(path)) return keepOnly(text, matched(text, HASH_COMMENT))
  if (CSS.test(path)) return keepOnly(text, matched(text, CSS_COMMENT))
  if (CODE.test(path))
    return keepOnly(
      text,
      commentSpans(text, () => true, path),
    )
  return ""
}

export const citationsIn = (path: string, text: string): Citation[] => {
  const prose = proseOf(path, text)
  return [...prose.matchAll(CITATION)].map((match) => ({
    citation: match[0],
    line: prose.slice(0, match.index).split("\n").length,
    path,
  }))
}

export const scanFiles = async (root: string, files: string[]): Promise<Citation[]> => {
  const found: Citation[] = []
  for (const file of files.toSorted()) {
    if (file.startsWith(NOTES) || file === CHANGELOG_PATH) continue
    if (![CODE, CSS, HASH, PROSE].some((read) => read.test(file))) continue
    if (!(await Bun.file(join(root, file)).exists())) continue
    found.push(...citationsIn(file, await Bun.file(join(root, file)).text()))
  }
  return found
}

if (import.meta.main) {
  const root = process.cwd()
  const files = (await Bun.$`git -C ${root} ls-files`.text()).split("\n").filter(Boolean)
  const found = await scanFiles(root, files)
  for (const { citation, line, path } of found) {
    console.error(
      `${path}:${line}: ${citation}, state the fact itself, or keep its history in ${NOTES}`,
    )
  }
  process.exit(found.length > 0 ? 1 : 0)
}
