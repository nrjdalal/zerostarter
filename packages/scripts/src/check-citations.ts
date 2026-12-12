import { join } from "pathe"

import { CHANGELOG_PATH } from "./changelog-manager"
import { commentSpans } from "./check-comments"

export type Citation = { citation: string; line: number; path: string }

const CODE = /\.(?:js|json|jsonc|mjs|ts|tsx)$/
const PROSE = /\.mdx?$/
const NOTES = ".github/notes/"
const CITATION = /(?:[\w.-]+\/[\w.-]+|(?<![&\w]))#\d+(?![\w-])/g
const CODE_SPAN = /^ *(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\1|`[^`\n]*`/gm

const blank = (text: string) => text.replace(/[^\n]/g, " ")

const proseOf = (path: string, text: string): string => {
  if (PROSE.test(path)) return text.replace(CODE_SPAN, blank)
  if (!CODE.test(path)) return ""
  let prose = ""
  let at = 0
  for (const [from, to] of commentSpans(text, () => true)) {
    prose += blank(text.slice(at, from)) + text.slice(from, to)
    at = to
  }
  return prose + blank(text.slice(at))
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
    if (!CODE.test(file) && !PROSE.test(file)) continue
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
