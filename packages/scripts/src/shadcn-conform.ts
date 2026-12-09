import { parseSync } from "oxc-parser"

export type Node = { [key: string]: any; end: number; start: number; type: string }
export type Edit = [start: number, end: number, text: string]
export type Tree = { nodes: Node[]; parent: Map<Node, Node>; program: Node; text: string }

export const splice = (text: string, edits: Edit[]) => {
  let out = text
  let floor = text.length
  for (const [start, end, insert] of edits.toSorted((a, b) => b[0] - a[0] || b[1] - a[1])) {
    if (end > floor) throw new Error(`splice: the edit at ${start} overlaps the one after it`)
    out = out.slice(0, start) + insert + out.slice(end)
    floor = start
  }
  return out
}

export const parse = (path: string, text: string): Tree => {
  const { errors, program } = parseSync(path, text, { lang: path.endsWith(".tsx") ? "tsx" : "ts" })
  if (errors.length) throw new Error(`shadcn: ${path} does not parse: ${errors[0]!.message}`)
  const nodes: Node[] = []
  const parent = new Map<Node, Node>()
  const visit = (node: Node) => {
    nodes.push(node)
    for (const key in node) {
      const value = node[key]
      if (!value || typeof value !== "object") continue
      for (const child of Array.isArray(value) ? value : [value])
        if (typeof child?.type === "string") {
          parent.set(child, node)
          visit(child)
        }
    }
  }
  visit(program as unknown as Node)
  nodes.sort((a, b) => a.start - b.start)
  return { nodes, parent, program: program as unknown as Node, text }
}

export const source = (tree: Tree, node: Node) => tree.text.slice(node.start, node.end)

const tagName = (name: Node): string =>
  name.type === "JSXMemberExpression" ? `${tagName(name.object)}.${name.property.name}` : name.name

const elements = (tree: Tree, name: string) =>
  tree.nodes.filter((n) => n.type === "JSXElement" && tagName(n.openingElement.name) === name)

const shapeChanged = (what: string, path: string) =>
  new Error(`sync-shadcn-customize: ${what} not found in ${path.split("/").at(-1)}; shape changed`)

const addParam = (tree: Tree, path: string, fn: string, name: string): Edit[] => {
  const pattern = tree.nodes.find((n) => n.type === "FunctionDeclaration" && n.id?.name === fn)
    ?.params[0]
  if (pattern?.type !== "ObjectPattern")
    throw shapeChanged(`an object pattern in ${fn}'s params`, path)
  if (pattern.properties.some((p: Node) => p.key?.name === name)) return []
  const rest = pattern.properties.find((p: Node) => p.type === "RestElement")
  if (!rest) throw shapeChanged(`a \`...props\` rest in ${fn}'s params`, path)
  return [[rest.start, rest.start, `${name}, `]]
}

const addImport = (tree: Tree, path: string, from: string, name: string, typed = false): Edit[] => {
  const imp = tree.program.body.find(
    (n: Node) => n.type === "ImportDeclaration" && n.source.value === from,
  )
  if (!imp) throw shapeChanged(`the ${from} import`, path)
  if (imp.specifiers.some((s: Node) => s.local.name === name)) return []
  const last = imp.specifiers.at(-1)
  return [[last.end, last.end, `, ${typed ? "type " : ""}${name}`]]
}

// WHY: button.tsx: Base UI render wiring (registry ships a plain native button).
export const patchButton = (tree: Tree, path: string) => {
  const el = elements(tree, "ButtonPrimitive")[0]?.openingElement
  if (!el) throw shapeChanged("<ButtonPrimitive>", path)
  const has = (name: string) => el.attributes.some((a: Node) => a.name?.name === name)
  const add = [
    ...(has("nativeButton") ? [] : ["nativeButton={!render}"]),
    ...(has("render") ? [] : ["render={render}"]),
  ]
  const spread = el.attributes.find((a: Node) => a.type === "JSXSpreadAttribute")
  const at = spread ? spread.start : (el.attributes.at(-1) ?? el.name).end
  return [
    ...addParam(tree, path, "Button", "render"),
    ...(add.length ? [[at, at, spread ? `${add.join(" ")} ` : ` ${add.join(" ")}`] as Edit] : []),
  ]
}

// WHY: checkbox.tsx: indeterminate. Base UI renders the indicator for checked OR indeterminate but sets data-indeterminate (never data-checked), so the registry's check-only indicator paints a partial selection as a check on an unfilled box; fill the box and swap the glyph to a minus. Both keyed off the data attribute rather than the prop, since Base UI also derives the state itself for a parent checkbox in a CheckboxGroup, where the prop is undefined.
const INDETERMINATE_CLASSES =
  "data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:data-indeterminate:bg-primary"
const INDETERMINATE_ICON =
  '<>\n<RiCheckLine className="in-data-indeterminate:hidden" />\n<RiSubtractLine className="hidden in-data-indeterminate:block" />\n</>'

export const patchCheckbox = (tree: Tree, path: string) => {
  const root = elements(tree, "CheckboxPrimitive.Root")[0]?.openingElement
  if (!root) throw shapeChanged("<CheckboxPrimitive.Root>", path)
  const classes = root.attributes.find((a: Node) => a.name?.name === "className")?.value?.expression
    ?.arguments?.[0]
  if (classes?.type !== "Literal" || typeof classes.value !== "string")
    throw shapeChanged('CheckboxPrimitive.Root className as cn("...")', path)
  const edits = addImport(tree, path, "@remixicon/react", "RiSubtractLine")
  if (!classes.value.includes("data-indeterminate:bg-primary"))
    edits.push([
      classes.start,
      classes.end,
      JSON.stringify(`${classes.value} ${INDETERMINATE_CLASSES}`),
    ])
  // WHY: the swapped-in markup still contains <RiCheckLine />, so check for the patch before the target
  if (!tree.text.includes("in-data-indeterminate:")) {
    const icon = elements(tree, "RiCheckLine")[0]
    if (!icon) throw shapeChanged("<RiCheckLine />", path)
    edits.push([icon.start, icon.end, INDETERMINATE_ICON])
  }
  return edits
}

// WHY: spinner.tsx: type props off the Remixicon component (registry retypes to "svg").
export const patchSpinner = (tree: Tree, path: string) => {
  const args = tree.nodes
    .filter(
      (n) => n.type === "TSTypeReference" && source(tree, n.typeName) === "React.ComponentProps",
    )
    .flatMap((n) => n.typeArguments?.params ?? [])
  const svg = args.find((a: Node) => source(tree, a) === '"svg"')
  if (!svg && !args.some((a: Node) => source(tree, a) === "RemixiconComponentType"))
    throw shapeChanged('React.ComponentProps<"svg">', path)
  return [
    ...addImport(tree, path, "@remixicon/react", "RemixiconComponentType", true),
    ...(svg ? [[svg.start, svg.end, "RemixiconComponentType"] as Edit] : []),
  ]
}

// WHY: sidebar.tsx: SidebarTrigger gains an optional children label.
export const patchSidebar = (tree: Tree, path: string) => {
  const icon = elements(tree, "RiSideBarLine")[0]
  if (!icon) throw shapeChanged("<RiSideBarLine />", path)
  const already = tree.parent
    .get(icon)
    ?.children?.some(
      (c: Node) => c.type === "JSXExpressionContainer" && c.expression.name === "children",
    )
  return [
    ...addParam(tree, path, "SidebarTrigger", "children"),
    ...(already ? [] : [[icon.end, icon.end, "\n{children}"] as Edit]),
  ]
}
