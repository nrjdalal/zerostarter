import { join } from "pathe"
import { Node, Project, SyntaxKind } from "ts-morph"

import { isStarter } from "./check-comments"

// WHY: holds AGENTS.md's A to Z rule for every JSON object's keys, every JSON string array and every string-literal array in TS/TSX; oxfmt already sorts imports and package.json, and an entry in sort-exceptions.json keeps a list whose order means something.

export type Exception = { anchor: string; path: string; reason: string }
export type Finding = {
  anchor: string
  fixable: boolean
  line: number
  path: string
  want: string[]
}

const SKIPPED = [".tests/", "packages/db/drizzle/meta/"]
const JSON_FILE = /\.jsonc?$/
const CODE_FILE = /\.tsx?$/
const EXCEPTIONS = "packages/scripts/src/sort-exceptions.json"

const compare = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true, sensitivity: "base" })

const sorted = (items: string[]) => items.toSorted(compare)

const isSorted = (items: string[]) =>
  items.every((item, i) => i === 0 || compare(items[i - 1]!, item) <= 0)

export const scanned = (path: string) =>
  (JSON_FILE.test(path) || (CODE_FILE.test(path) && !path.endsWith(".d.ts"))) &&
  !path.endsWith("package.json") &&
  !SKIPPED.some((dir) => path.startsWith(dir))

const pointer = (parts: string[]) =>
  `/${parts.map((part) => part.replaceAll("~", "~0").replaceAll("/", "~1")).join("/")}`

export const checkJson = (path: string, text: string): Finding[] => {
  const fixable = !/\/[*/]/.test(text.replace(/"(?:[^"\\]|\\.)*"/g, ""))
  const found: Finding[] = []
  const walk = (value: unknown, parts: string[]) => {
    if (Array.isArray(value)) {
      if (value.length > 1 && value.every((item) => typeof item === "string") && !isSorted(value))
        found.push({ anchor: pointer(parts), fixable, line: 0, path, want: sorted(value) })
      value.forEach((item, i) => walk(item, [...parts, String(i)]))
    } else if (value && typeof value === "object") {
      const keys = Object.keys(value)
      if (!isSorted(keys))
        found.push({ anchor: pointer(parts), fixable, line: 0, path, want: sorted(keys) })
      for (const key of keys) walk((value as Record<string, unknown>)[key], [...parts, key])
    }
  }
  walk(Bun.JSONC.parse(text), [])
  return found
}

export const fixJson = (text: string, keep: (anchor: string) => boolean): string => {
  const order = (value: unknown, parts: string[]): unknown => {
    const kept = keep(pointer(parts))
    if (Array.isArray(value)) {
      const items = value.map((item, i) => order(item, [...parts, String(i)]))
      return !kept && items.every((item) => typeof item === "string")
        ? sorted(items as string[])
        : items
    }
    if (!value || typeof value !== "object") return value
    const keys = Object.keys(value)
    return Object.fromEntries(
      (kept ? keys : sorted(keys)).map((key) => [
        key,
        order((value as Record<string, unknown>)[key], [...parts, key]),
      ]),
    )
  }
  return `${JSON.stringify(order(Bun.JSONC.parse(text), []), null, 2)}\n`
}

const STRINGS = new Set([
  SyntaxKind.StringLiteral,
  SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.TemplateExpression,
])

const textOf = (node: Node) =>
  Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)
    ? node.getLiteralText()
    : node.getText().slice(1, -1)

const anchorOf = (node: Node) => {
  const names: string[] = []
  for (const parent of node.getAncestors()) {
    if (Node.isPropertyAssignment(parent))
      names.unshift(parent.getName().replace(/^["'](.*)["']$/, "$1"))
    if (Node.isVariableDeclaration(parent) || Node.isFunctionDeclaration(parent)) {
      names.unshift(parent.getName() ?? "default")
      break
    }
  }
  return names.join(".")
}

const isArgv = (node: Node) => {
  const parent = node.getParent()
  return (
    Node.isCallExpression(parent) &&
    parent.getArguments().includes(node as never) &&
    !parent.getExpression().getText().endsWith(".enum")
  )
}

const project = new Project({ useInMemoryFileSystem: true })

export const checkCode = (path: string, text: string): (Finding & { node: Node })[] =>
  project
    .createSourceFile(path, text, { overwrite: true })
    .getDescendantsOfKind(SyntaxKind.ArrayLiteralExpression)
    .flatMap((array) => {
      const elements = array.getElements()
      if (elements.length < 2 || !elements.every((e) => STRINGS.has(e.getKind())) || isArgv(array))
        return []
      const items = elements.map(textOf)
      if (isSorted(items)) return []
      const fixable = !/\/[*/]/.test(
        elements.reduce((rest, e) => rest.replace(e.getText(), ""), array.getText()),
      )
      return [
        {
          anchor: anchorOf(array),
          fixable,
          line: array.getStartLineNumber(),
          node: array,
          path,
          want: sorted(items),
        },
      ]
    })

export const fixCode = (path: string, text: string, keep: (anchor: string) => boolean) => {
  for (const finding of checkCode(path, text).reverse()) {
    if (keep(finding.anchor) || !finding.fixable) continue
    const elements = finding.node.asKindOrThrow(SyntaxKind.ArrayLiteralExpression).getElements()
    const texts = elements
      .map((element) => ({ key: textOf(element), text: element.getText() }))
      .toSorted((a, b) => compare(a.key, b.key))
    elements.forEach((element, i) => element.replaceWithText(texts[i]!.text))
  }
  return project.getSourceFileOrThrow(path).getFullText()
}

// WHY: a fork lacks the paths .gitpickignore lists, such as packages/cli, so in a fork an entry for a file it does not have is not stale.
export const unknownExceptions = (
  exceptions: Exception[],
  findings: Finding[],
  present?: string[],
) =>
  exceptions.filter(
    (e) =>
      (!present || present.includes(e.path)) &&
      !findings.some((f) => f.path === e.path && f.anchor === e.anchor),
  )

if (import.meta.main) {
  const root = process.cwd()
  const fix = process.argv.includes("--fix")
  const exceptions: Exception[] = await Bun.file(join(root, EXCEPTIONS)).json()
  const kept = (path: string) => (anchor: string) =>
    exceptions.some((e) => e.path === path && e.anchor === anchor)
  const files = (await Bun.$`git -C ${root} ls-files`.text()).split("\n").filter(scanned)
  const all: Finding[] = []
  const written: string[] = []
  for (const path of files) {
    const file = Bun.file(join(root, path))
    if (!(await file.exists())) continue
    const text = await file.text()
    const found = JSON_FILE.test(path) ? checkJson(path, text) : checkCode(path, text)
    all.push(...found)
    if (fix && found.some((f) => f.fixable && !kept(path)(f.anchor))) {
      await Bun.write(
        file,
        JSON_FILE.test(path) ? fixJson(text, kept(path)) : fixCode(path, text, kept(path)),
      )
      written.push(path)
    }
  }
  if (written.length) await Bun.$`bun fmt ${written}`.cwd(root).quiet()
  const fork = !(await isStarter(root))
  const stale = unknownExceptions(exceptions, all, fork ? files : undefined)
  const unordered = !isSorted(exceptions.map((e) => `${e.path} ${e.anchor}`))
  const blank = exceptions.filter((e) => !e.reason?.trim())
  const left = all.filter((f) => !kept(f.path)(f.anchor) && !(fix && f.fixable))
  for (const f of left)
    console.error(
      `${f.path}${f.line ? `:${f.line}` : ""} ${f.anchor}: want ${f.want.join(", ")}${f.fixable ? "" : " (sort by hand)"}`,
    )
  for (const e of stale)
    console.error(`${EXCEPTIONS}: ${e.path} ${e.anchor} is in order or gone; drop it`)
  for (const e of blank) console.error(`${EXCEPTIONS}: ${e.path} ${e.anchor} needs a reason`)
  if (unordered) console.error(`${EXCEPTIONS}: keep the entries A to Z by path, then anchor`)
  if (left.length || stale.length || blank.length || unordered) {
    console.error(
      `sort-check: ${left.length} lists out of A to Z order. Run bun packages/scripts/src/sort-check.ts --fix, or add an entry to ${EXCEPTIONS}`,
    )
    process.exit(1)
  }
}
