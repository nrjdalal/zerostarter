import { parseSync } from "oxc-parser"
import { join } from "pathe"

// WHY: holds AGENTS.md's A to Z rule for every JSON object's keys, every JSON string array and every string-literal array in TS/TSX; oxfmt already sorts imports and package.json, a `// KEEP ORDER: <reason>` line keeps one list or object as written, and sort-exceptions.json does that for a file that takes no comments.

export type Exception = { anchor: string; path: string; reason: string }
export type Finding = {
  anchor: string
  fixable: boolean
  line: number
  path: string
  want: string[]
}

type Node = { [key: string]: unknown; end: number; start: number; type: string }
type Element = { end: number; key: string; node: Node; start: number }

const SKIPPED = [".tests/", "packages/db/drizzle/meta/"]
const JSON_FILE = /\.jsonc?$/
const CODE_FILE = /\.tsx?$/
const EXCEPTIONS = "packages/scripts/src/sort-exceptions.json"

export const compare = (a: string, b: string) =>
  a.localeCompare(b, "en", { numeric: true, sensitivity: "base" })

const sorted = (items: string[]) => items.toSorted(compare)

const isSorted = (items: string[]) =>
  items.every((item, i) => i === 0 || compare(items[i - 1]!, item) <= 0)

const MARKER = /^\s*(?:\/\/|\{\/\*) KEEP ORDER:(?: ((?!\*\/)\S.*?))?(?: \*\/\})?\s*$/

const ANY_CASE = /^\s*(?:\/\/|\{\/\*)\s*keep order:/i

export const reasonless = (text: string) =>
  text.split("\n").flatMap((line, i) => {
    const marker = MARKER.exec(line)
    return marker && !marker[1] ? [i + 1] : []
  })

export const miscased = (text: string) =>
  text.split("\n").flatMap((line, i) => (ANY_CASE.test(line) && !MARKER.test(line) ? [i + 1] : []))

// WHY: the AST below is ESTree, so each check names the TypeScript node it stood for before: a destructuring assignment's pattern was an array or object literal there, a binding pattern was not, and a ChainExpression had no node at all.
type Tree = {
  isLiteral: (node: Node) => boolean
  isProperty: (node: Node) => boolean
  lineOf: (offset: number) => number
  nodes: Node[]
  parentOf: (node: Node) => Node | undefined
}

const PATTERNS = new Set([
  "ArrayPattern",
  "AssignmentPattern",
  "ObjectPattern",
  "Property",
  "RestElement",
])

const parse = (path: string, text: string): Tree => {
  const { program } = parseSync(path, text, { lang: path.endsWith(".tsx") ? "tsx" : "ts" })
  const nodes: Node[] = []
  const parents = new Map<Node, Node>()
  const assigned = new Set<Node>()
  const visit = (node: Node) => {
    nodes.push(node)
    const target = assigned.has(node)
    const children: Node[] = []
    let ordered = true
    for (const key in node) {
      const value = node[key]
      if (!value || typeof value !== "object") continue
      for (const child of (Array.isArray(value) ? value : [value]) as (Node | null)[]) {
        if (typeof child?.type !== "string") continue
        parents.set(child, node)
        if (
          (key === "left" &&
            (node.type === "AssignmentExpression" ||
              ((node.type === "ForInStatement" || node.type === "ForOfStatement") &&
                child.type !== "VariableDeclaration"))) ||
          (target &&
            PATTERNS.has(node.type) &&
            !(node.type === "AssignmentPattern" && key === "right"))
        )
          assigned.add(child)
        if (children.length && children.at(-1)!.start > child.start) ordered = false
        children.push(child)
      }
    }
    if (!ordered) children.sort((a, b) => a.start - b.start)
    for (const child of children) visit(child)
  }
  visit(program as unknown as Node)
  const starts = [0]
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1)
  const lineOf = (offset: number) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (starts[mid]! <= offset) low = mid
      else high = mid - 1
    }
    return low + 1
  }
  const parentOf = (node: Node) => {
    let parent = parents.get(node)
    while (parent?.type === "ChainExpression") parent = parents.get(parent)
    return parent
  }
  return {
    isLiteral: (node) =>
      node.type === "ArrayExpression" ||
      node.type === "ObjectExpression" ||
      ((node.type === "ArrayPattern" || node.type === "ObjectPattern") && assigned.has(node)),
    isProperty: (node) => {
      if (node.type !== "Property" || node.kind !== "init" || node.method || node.shorthand)
        return false
      const parent = parents.get(node)
      return (
        parent?.type === "ObjectExpression" ||
        (parent?.type === "ObjectPattern" && assigned.has(parent))
      )
    },
    lineOf,
    nodes,
    parentOf,
  }
}

const WRAPPERS = new Set([
  "CallExpression",
  "NewExpression",
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
])

const isWrapper = (node: Node) =>
  WRAPPERS.has(node.type) || (node.type === "MemberExpression" && !node.computed)

const LOOPS = new Set(["ForInStatement", "ForOfStatement", "ForStatement"])

// WHY: a marker covers one level, so the outermost list or object below it claims it, and a child starting on the same line is still checked.
const claims = (lines: string[], tree: Tree) => {
  const claimed = new Set<number>()
  return (node: Node) => {
    const starts = [tree.lineOf(node.start)]
    let owner = tree.parentOf(node)
    while (owner && isWrapper(owner)) owner = tree.parentOf(owner)
    if (owner && tree.isProperty(owner)) starts.push(tree.lineOf(owner.start))
    if (owner?.type === "VariableDeclarator") {
      const declaration = tree.parentOf(owner)
      const statement = declaration && tree.parentOf(declaration)
      starts.push(
        !declaration ||
          (statement &&
            LOOPS.has(statement.type) &&
            (statement.init === declaration || statement.left === declaration))
          ? 0
          : tree.lineOf(
              statement?.type === "ExportNamedDeclaration" ? statement.start : declaration.start,
            ),
      )
    }
    const line = starts.find((start) => MARKER.test(lines[start - 2] ?? ""))
    if (line === undefined || claimed.has(line)) return false
    claimed.add(line)
    return true
  }
}

export const scanned = (path: string) =>
  (JSON_FILE.test(path) || (CODE_FILE.test(path) && !path.endsWith(".d.ts"))) &&
  !path.endsWith("package.json") &&
  !SKIPPED.some((dir) => path.startsWith(dir))

const isString = (node: Node | null) => node?.type === "Literal" && typeof node.value === "string"

const textOf = (node: Node, text: string) => {
  if (isString(node)) return node.value as string
  const [quasi] = node.quasis as { value: { cooked: string | null } }[]
  return (node.expressions as Node[]).length === 0 && quasi?.value.cooked != null
    ? quasi.value.cooked
    : text.slice(node.start + 1, node.end - 1)
}

const pointer = (parts: string[]) =>
  `/${parts.map((part) => part.replaceAll("~", "~0").replaceAll("/", "~1")).join("/")}`

export const checkJson = (path: string, text: string): Finding[] => {
  const fixable = !/\/[*/]/.test(text.replace(/"(?:[^"\\]|\\.)*"/g, ""))
  const source = `(${text}\n)`
  const tree = parse(`${path}.ts`, source)
  const marked = claims(text.split("\n"), tree)
  const keyOf = (property: Node) => {
    const key = property.key as Node
    return isString(key) ? (key.value as string) : source.slice(key.start, key.end)
  }
  const found: Finding[] = []
  const push = (node: Node, parts: string[], items: string[]) => {
    if (!marked(node) && !isSorted(items))
      found.push({
        anchor: pointer(parts),
        fixable,
        line: tree.lineOf(node.start),
        path,
        want: sorted(items),
      })
  }
  const walk = (node: Node | null | undefined, parts: string[]) => {
    if (node?.type === "ArrayExpression") {
      const elements = node.elements as (Node | null)[]
      if (elements.length > 1 && elements.every(isString))
        push(
          node,
          parts,
          elements.map((element) => element!.value as string),
        )
      else marked(node)
      elements.forEach((element, i) => walk(element, [...parts, String(i)]))
    } else if (node?.type === "ObjectExpression") {
      const properties = node.properties as Node[]
      push(node, parts, properties.map(keyOf))
      for (const property of properties) walk(property.value as Node, [...parts, keyOf(property)])
    }
  }
  const [statement] = tree.nodes[0]!.body as Node[]
  walk((statement?.expression as Node | undefined)?.expression as Node | undefined, [])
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

const nameOf = (node: Node, text: string) => {
  const end = (node.typeAnnotation as Node | null)?.start ?? node.end
  return text.slice(node.start, end).replace(/\s*\??\s*:?\s*$/, "")
}

const closingBracket = (text: string, from: number) => {
  for (let i = from; i < text.length; i++) {
    if (text.startsWith("/*", i)) i = text.indexOf("*/", i + 2) + 1
    else if (text.startsWith("//", i)) i = text.indexOf("\n", i)
    else if (text[i] === "]") return i
  }
  return -1
}

const anchorOf = (tree: Tree, node: Node, text: string) => {
  const names: string[] = []
  for (let parent = tree.parentOf(node); parent; parent = tree.parentOf(parent)) {
    if (tree.isProperty(parent)) {
      const key = parent.key as Node
      const name = parent.computed
        ? text.slice(parent.start, closingBracket(text, key.end) + 1)
        : key.type === "Identifier"
          ? (key.name as string)
          : text.slice(key.start, key.end)
      names.unshift(name.replace(/^["'](.*)["']$/, "$1"))
    }
    if (parent.type === "VariableDeclarator") {
      const id = parent.id as Node
      names.unshift(id.type === "Identifier" ? (id.name as string) : nameOf(id, text))
      break
    }
    if (parent.type === "FunctionDeclaration" || parent.type === "TSDeclareFunction") {
      names.unshift(((parent.id as Node | null)?.name as string | undefined) ?? "default")
      break
    }
  }
  return names.join(".")
}

const isArgv = (tree: Tree, node: Node, text: string) => {
  const parent = tree.parentOf(node)
  if (parent?.type !== "CallExpression") return false
  const callee = parent.callee as Node
  return (
    (parent.arguments as Node[]).includes(node) &&
    !text.slice(callee.start, callee.end).endsWith(".enum")
  )
}

export const checkCode = (path: string, text: string): (Finding & { elements: Element[] })[] => {
  const tree = parse(path, text)
  const marked = claims(text.split("\n"), tree)
  return tree.nodes
    .filter(tree.isLiteral)
    .filter((node) => !marked(node))
    .flatMap((array) => {
      if (array.type !== "ArrayExpression") return []
      const nodes = array.elements as (Node | null)[]
      if (
        nodes.length < 2 ||
        !nodes.every((e) => isString(e) || e?.type === "TemplateLiteral") ||
        isArgv(tree, array, text)
      )
        return []
      const elements = (nodes as Node[]).map((e) => ({
        end: e.end,
        key: textOf(e, text),
        node: e,
        start: e.start,
      }))
      const items = elements.map((e) => e.key)
      if (isSorted(items)) return []
      const fixable = !/\/[*/]/.test(
        elements.reduce(
          (rest, e) => rest.replace(text.slice(e.start, e.end), ""),
          text.slice(array.start, array.end),
        ),
      )
      return [
        {
          anchor: anchorOf(tree, array, text),
          elements,
          fixable,
          line: tree.lineOf(array.start),
          path,
          want: sorted(items),
        },
      ]
    })
}

export const fixCode = (path: string, text: string, keep: (anchor: string) => boolean) => {
  let out = text
  for (const finding of checkCode(path, text).reverse()) {
    if (keep(finding.anchor) || !finding.fixable) continue
    const texts = finding.elements
      .map((e) => ({ key: textOf(e.node, out), text: out.slice(e.start, e.end) }))
      .toSorted((a, b) => compare(a.key, b.key))
    for (let i = finding.elements.length - 1; i >= 0; i--) {
      const { end, start } = finding.elements[i]!
      out = out.slice(0, start) + texts[i]!.text + out.slice(end)
    }
  }
  return out
}

// WHY: a project does not have every file the list names, so an entry for a file that is not there is not stale.
export const unknownExceptions = (
  exceptions: Exception[],
  findings: Finding[],
  present: string[],
) =>
  exceptions.filter(
    (e) =>
      present.includes(e.path) && !findings.some((f) => f.path === e.path && f.anchor === e.anchor),
  )

if (import.meta.main) {
  const root = process.cwd()
  const fix = process.argv.includes("--fix")
  const exceptions: Exception[] = await Bun.file(join(root, EXCEPTIONS)).json()
  const kept = (path: string) => (anchor: string) =>
    exceptions.some((e) => e.path === path && e.anchor === anchor)
  const files = (await Bun.$`git -C ${root} ls-files`.text()).split("\n").filter(scanned)
  const all: Finding[] = []
  const unexplained: string[] = []
  const written: string[] = []
  for (const path of files) {
    const file = Bun.file(join(root, path))
    if (!(await file.exists())) continue
    const text = await file.text()
    const found = JSON_FILE.test(path) ? checkJson(path, text) : checkCode(path, text)
    all.push(...found)
    for (const line of reasonless(text))
      unexplained.push(`${path}:${line}: KEEP ORDER: needs a reason`)
    for (const line of miscased(text))
      unexplained.push(`${path}:${line}: write the marker as KEEP ORDER:`)
    if (fix && found.some((f) => f.fixable && !kept(path)(f.anchor))) {
      await Bun.write(
        file,
        JSON_FILE.test(path) ? fixJson(text, kept(path)) : fixCode(path, text, kept(path)),
      )
      written.push(path)
    }
  }
  if (written.length) await Bun.$`bun fmt ${written}`.cwd(root).quiet()
  const there = await Promise.all(exceptions.map((e) => Bun.file(join(root, e.path)).exists()))
  const present = exceptions.filter((_, i) => there[i]).map((e) => e.path)
  const stale = unknownExceptions(exceptions, all, present)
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
  for (const problem of unexplained) console.error(problem)
  if (unordered) console.error(`${EXCEPTIONS}: keep the entries A to Z by path, then anchor`)
  if (left.length || stale.length || blank.length || unexplained.length || unordered) {
    console.error(
      `sort-check: ${left.length} lists out of A to Z order. Run bun packages/scripts/src/sort-check.ts --fix, or put a "// KEEP ORDER: <reason>" line above a list whose order means something`,
    )
    process.exit(1)
  }
}
