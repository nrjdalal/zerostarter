import { parseSync } from "oxc-parser"
import { basename, join } from "pathe"

import { counted } from "@/check-comments"

export type Node = { [key: string]: any; end: number; start: number; type: string }
export type Edit = [start: number, end: number, text: string]
export type Tree = {
  comments: [start: number, end: number][]
  nodes: Node[]
  parent: Map<Node, Node>
  program: Node
  text: string
}

export const shadcnPaths = async (web: string) => {
  const components = join(web, "components.json")
  const config: { aliases: Record<string, string>; tailwind: { css: string } } =
    await Bun.file(components).json()
  const { paths }: { paths: Record<string, string[]> } = (
    await Bun.file(join(web, "tsconfig.json")).json()
  ).compilerOptions
  const resolve = (alias: string | undefined) => {
    const [exact] = paths[alias ?? ""] ?? []
    if (exact) return join(web, exact)
    for (const [key, [target]] of Object.entries(paths).toSorted(
      ([a], [b]) => b.length - a.length,
    )) {
      const prefix = key.slice(0, -1)
      if (alias?.startsWith(prefix) && key.endsWith("/*") && target?.endsWith("/*"))
        return join(web, target.slice(0, -1), alias.slice(prefix.length))
    }
    throw new Error(`shadcn: no tsconfig path resolves the alias ${alias}; shape changed`)
  }
  return {
    components,
    css: join(web, config.tailwind.css),
    hooks: resolve(config.aliases.hooks),
    owned: [config.aliases.hooks, config.aliases.lib, config.aliases.ui].map(resolve),
    ui: resolve(config.aliases.ui),
    utils: resolve(config.aliases.utils),
  }
}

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
  const { comments, errors, program } = parseSync(path, text, {
    lang: path.endsWith(".tsx") ? "tsx" : "ts",
  })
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
  return {
    comments: comments.map(({ end, start }) => [start, end]),
    nodes,
    parent,
    program: program as unknown as Node,
    text,
  }
}

export const source = (tree: Tree, node: Node) => tree.text.slice(node.start, node.end)

const KEYED = new Set([
  "MethodDefinition",
  "Property",
  "PropertyDefinition",
  "TSMethodSignature",
  "TSPropertySignature",
])

const isMemberName = (parent: Node | undefined, id: Node) => {
  if (!parent) return false
  if (parent.type === "MemberExpression") return parent.property === id && !parent.computed
  if (parent.type === "JSXMemberExpression") return parent.property === id
  if (parent.type === "TSQualifiedName") return parent.right === id
  if (parent.type === "JSXAttribute") return parent.name === id
  if (parent.type === "ImportSpecifier") return parent.imported === id
  if (parent.type === "ExportSpecifier") return parent.exported === id
  return KEYED.has(parent.type) && parent.key === id && !parent.computed
}

const references = (tree: Tree, name?: string) =>
  tree.nodes.filter(
    (n) =>
      (n.type === "Identifier" || n.type === "JSXIdentifier") &&
      (name === undefined || n.name === name) &&
      !isMemberName(tree.parent.get(n), n),
  )

export const unnamespace = (path: string, text: string) => {
  const tree = parse(path, text)
  const decl = tree.program.body.find(
    (n: Node) =>
      n.type === "ImportDeclaration" &&
      n.specifiers.some((s: Node) => s.type === "ImportNamespaceSpecifier"),
  )
  if (!decl) return null
  if (decl.specifiers.length > 1)
    throw new Error(
      `shadcn-conform: ${basename(path)} imports a name beside a namespace; shape changed`,
    )
  const ns: Node = decl.specifiers.find((s: Node) => s.type === "ImportNamespaceSpecifier").local
  const where = `${ns.name} in ${basename(path)}`
  const values = new Set<string>()
  const types = new Set<string>()
  const edits: Edit[] = []
  const uses = references(tree, ns.name).filter((id) => id !== ns)
  for (const id of uses) {
    const parent = tree.parent.get(id)!
    if (
      ((parent.type === "MemberExpression" && !parent.computed) ||
        parent.type === "JSXMemberExpression") &&
      parent.object === id
    )
      values.add(parent.property.name)
    else if (parent.type === "TSQualifiedName" && parent.left === id) types.add(parent.right.name)
    else throw new Error(`shadcn-conform: ${where} is used whole; shape changed`)
    edits.push([parent.start, parent.end, (parent.property ?? parent.right).name])
  }
  const taken = new Set(references(tree).map((id) => id.name))
  for (const name of [...values, ...types])
    if (taken.has(name))
      throw new Error(`shadcn-conform: ${where}.${name} clashes with a local ${name}`)
  const from = decl.source.value
  const fresh: string[] = []
  for (const [names, kind] of [
    [[...values].toSorted(), "value"],
    [[...types].filter((name) => !values.has(name)).toSorted(), "type"],
  ] as const) {
    if (!names.length) continue
    const sibling = tree.program.body.find(
      (n: Node) =>
        n !== decl &&
        n.type === "ImportDeclaration" &&
        n.source.value === from &&
        n.importKind === kind &&
        n.specifiers.length &&
        n.specifiers.every((s: Node) => s.type === "ImportSpecifier"),
    )
    if (sibling)
      edits.push([
        sibling.specifiers.at(-1).end,
        sibling.specifiers.at(-1).end,
        `, ${names.join(", ")}`,
      ])
    else
      fresh.push(
        `import ${kind === "type" ? "type " : ""}{ ${names.join(", ")} } from ${source(tree, decl.source)}`,
      )
  }
  const end = text[decl.end] === "\n" ? decl.end + 1 : decl.end
  edits.push(fresh.length ? [decl.start, decl.end, fresh.join("\n")] : [decl.start, end, ""])
  return splice(text, edits)
}

const SCOPES = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
  "Program",
])

const TYPES = new Set([
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSTypeAnnotation",
  "TSTypeParameterInstantiation",
  "TSTypeQuery",
  "TSTypeReference",
])

const ancestors = (tree: Tree, node: Node) => {
  const found: Node[] = []
  for (let at = tree.parent.get(node); at; at = tree.parent.get(at)) found.push(at)
  return found
}

const scopeOf = (tree: Tree, node: Node) => ancestors(tree, node).find((a) => SCOPES.has(a.type))

export const toArrow = (path: string, text: string) => {
  const tree = parse(path, text)
  const fn = tree.nodes.find(
    (n) =>
      n.type === "FunctionDeclaration" &&
      n.id &&
      n.body &&
      tree.parent.get(n)?.type !== "ExportDefaultDeclaration",
  )
  if (!fn) return null
  const name: string = fn.id.name
  const where = `${name} in ${basename(path)}`
  const inside = (n: Node) => n.start >= fn.start && n.end <= fn.end
  if (
    fn.generator ||
    tree.nodes.some(
      (n) =>
        (n.type === "TSDeclareFunction" || (n.type === "FunctionDeclaration" && !n.body)) &&
        n.id?.name === name,
    )
  )
    throw new Error(`shadcn-conform: ${where} is a generator or overloaded; shape changed`)
  if (
    tree.nodes.some((n) => n.type === "ThisExpression" && inside(n)) ||
    references(tree, "arguments").some(inside)
  )
    throw new Error(`shadcn-conform: ${where} reads this or arguments; shape changed`)
  const early = references(tree, name).find(
    (id) =>
      id.start < fn.start &&
      scopeOf(tree, id) === scopeOf(tree, fn) &&
      !ancestors(tree, id).some((a) => TYPES.has(a.type)),
  )
  if (early)
    throw new Error(
      `shadcn-conform: ${where} runs before its declaration as a const; shape changed`,
    )
  const open = text.indexOf("(", (fn.typeParameters ?? fn.id).end) + 1
  const close = text.lastIndexOf(")", (fn.returnType ?? fn.body).start)
  const generics = fn.typeParameters
    ? `<${fn.typeParameters.params.map((p: Node) => source(tree, p)).join(", ")},>`
    : ""
  const returns = fn.returnType ? source(tree, fn.returnType) : ""
  return splice(text, [
    [
      fn.start,
      fn.end,
      `const ${name} = ${fn.async ? "async " : ""}${generics}(${text.slice(open, close)})${returns} => ${source(tree, fn.body)}`,
    ],
  ])
}

const renderedText = (raw: string) => {
  const lines = raw.replaceAll("\t", " ").split(/\r\n|\n|\r/)
  const last = Math.max(
    0,
    lines.findLastIndex((line) => /[^ ]/.test(line)),
  )
  let out = ""
  for (const [i, line] of lines.entries()) {
    let kept = i ? line.replace(/^ +/, "") : line
    if (i < lines.length - 1) kept = kept.replace(/ +$/, "")
    if (kept) out += i === last ? kept : `${kept} `
  }
  return out
}

const renders = (nodes: Node[], text: string) =>
  nodes
    .filter((n) => n.type === "JSXElement" || n.type === "JSXFragment")
    .map((n) =>
      n.children
        .map((child: Node) => {
          if (child.type === "JSXText") {
            const raw = text.slice(child.start, child.end)
            return (/[\t\u2028\u2029]|&#/.test(raw) ? `\0${raw}\0` : renderedText(raw)).replace(
              /&(?=#?\w+;)/g,
              "\0&",
            )
          }
          if (child.expression?.type === "JSXEmptyExpression") return ""
          if (typeof child.expression?.value === "string") return child.expression.value
          return `\0${child.type}`
        })
        .join(""),
    )
    .join("\n")

export const uncomment = (path: string, text: string): [string, number] => {
  const tree = parse(path, text)
  const blocks = tree.nodes
    .filter(
      (n) => n.type === "JSXExpressionContainer" && n.expression.type === "JSXEmptyExpression",
    )
    .map((n) => [n.start, n.end] as const)
  const comments = tree.comments.filter(([from, to]) => counted(text.slice(from, to)))
  const spans = comments
    .map(
      ([from, to]) =>
        blocks.find(([start, end]) => start < from && to < end) ?? ([from, to] as const),
    )
    .filter((span, i, all) => span !== all[i - 1])
  let out = text
  for (const span of spans.toReversed()) {
    const [from, to] = span
    const start = out.lastIndexOf("\n", from - 1) + 1
    const newline = out.indexOf("\n", to)
    const end = newline === -1 ? out.length : newline + 1
    const before = out.slice(start, from).trim()
    const after = out.slice(to, end).trim()
    const lead = out.slice(0, from).replace(/[ \t]+$/, "")
    const rest = out.slice(to).replace(/^[ \t]+/, "")
    const space = blocks.includes(span) ? '{" "}' : ""
    if (!before && !after) out = out.slice(0, start) + out.slice(end)
    else if (!after)
      out = lead + (lead.length < from ? space : "") + out.slice(newline === -1 ? end : newline)
    else if (!before) out = out.slice(0, from) + (rest.length < out.length - to ? space : "") + rest
    else if (space) out = out.slice(0, from) + out.slice(to)
    else out = lead + (/[\n\r\u2028\u2029]/.test(out.slice(from, to)) ? "\n" : " ") + rest
  }
  if (comments.length && renders(parse(path, out).nodes, out) !== renders(tree.nodes, text))
    throw new Error(
      `shadcn-conform: dropping a comment changes what ${basename(path)} renders; shape changed`,
    )
  return [out, comments.length]
}

const tagName = (name: Node): string =>
  name.type === "JSXMemberExpression" ? `${tagName(name.object)}.${name.property.name}` : name.name

const elements = (tree: Tree, name: string) =>
  tree.nodes.filter((n) => n.type === "JSXElement" && tagName(n.openingElement.name) === name)

const shapeChanged = (what: string, path: string) =>
  new Error(`shadcn-customize: ${what} not found in ${basename(path)}; shape changed`)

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

const FOCUSABLE_DISABLED = "aria-disabled:pointer-events-none aria-disabled:opacity-50"

// WHY: button.tsx: Base UI render wiring (registry ships a plain native button), and the disabled look on a focusableWhenDisabled button, which Base UI marks aria-disabled in place of disabled so it keeps focus.
export const patchButton = (tree: Tree, path: string) => {
  const el = elements(tree, "ButtonPrimitive")[0]?.openingElement
  if (!el) throw shapeChanged("<ButtonPrimitive>", path)
  const base = tree.nodes.find((n) => n.type === "CallExpression" && n.callee.name === "cva")
    ?.arguments[0]
  if (base?.type !== "Literal" || typeof base.value !== "string")
    throw shapeChanged('cva("...")', path)
  const has = (name: string) => el.attributes.some((a: Node) => a.name?.name === name)
  const add = [
    ...(has("nativeButton") ? [] : ["nativeButton={!render}"]),
    ...(has("render") ? [] : ["render={render}"]),
  ]
  const spread = el.attributes.find((a: Node) => a.type === "JSXSpreadAttribute")
  const at = spread ? spread.start : (el.attributes.at(-1) ?? el.name).end
  return [
    ...(base.value.includes("aria-disabled:opacity-50")
      ? []
      : [[base.start, base.end, JSON.stringify(`${base.value} ${FOCUSABLE_DISABLED}`)] as Edit]),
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
    ...passLabelPointer(tree, path),
  ]
}

const LABEL_HIDDEN = "group-data-[collapsible=icon]:opacity-0"
const LABEL_PASSES = "group-data-[collapsible=icon]:pointer-events-none"

// WHY: sidebar.tsx: a collapsed rail hides each group label by opacity and pulls it up over the group's first icon, where it still takes the pointer and that icon's tooltip never opens
const passLabelPointer = (tree: Tree, path: string): Edit[] => {
  const fn = tree.nodes.find(
    (n) => n.type === "FunctionDeclaration" && n.id?.name === "SidebarGroupLabel",
  )
  const classes = fn
    ? tree.nodes.find(
        (n) =>
          n.type === "Literal" &&
          n.start > fn.start &&
          n.end < fn.end &&
          typeof n.value === "string" &&
          n.value.includes(LABEL_HIDDEN),
      )
    : undefined
  if (!classes) throw shapeChanged(`SidebarGroupLabel's "${LABEL_HIDDEN}" class`, path)
  if (classes.value.includes(LABEL_PASSES)) return []
  return [[classes.start, classes.end, JSON.stringify(`${classes.value} ${LABEL_PASSES}`)]]
}

// WHY: toast.tsx: Base UI's Toast.Close sets aria-hidden while the stack is collapsed and the button is unfocused, yet keeps it in the tab order, so a screen reader skips the close button; an explicit undefined wins Base UI's prop merge and drops the attribute, and the icon keeps its own aria-hidden.
export const patchToast = (tree: Tree, path: string) => {
  const el = elements(tree, "ToastPrimitive.Close")[0]?.openingElement
  if (!el) throw shapeChanged("<ToastPrimitive.Close>", path)
  if (el.attributes.some((a: Node) => a.name?.name === "aria-hidden")) return []
  const spread = el.attributes.find((a: Node) => a.type === "JSXSpreadAttribute")
  if (!spread) throw shapeChanged("a `{...props}` spread on <ToastPrimitive.Close>", path)
  return [[spread.start, spread.start, "aria-hidden={undefined} "] as Edit]
}

// WHY: toast.tsx: ToastStatic shows a notice the page already holds at render (a `?error=` in the address), which `toast.add` would drop, since Base UI's manager reaches only a provider that subscribed in an effect. It reads the Toaster's own classes and close button from hoisted constants, so a sync changes both, and while a real toast shows it sits behind it, one gap up, as Base UI stacks a second toast.
const TOAST_CLASSES = {
  toastClassName: "ToastPrimitive.Root",
  toastCloseClassName: "ToastPrimitive.Close",
  toastContentClassName: "ToastPrimitive.Content",
  toastTitleClassName: "ToastPrimitive.Title",
  toastViewportClassName: "ToastPrimitive.Viewport",
}
const TOAST_STATIC = `const ToastStatic = ({ onClose, title, type }: { onClose: () => void; title: string; type?: string }) => (
  <div data-slot="toast-static" className={toastViewportClassName}>
    <div data-slot="toast" role="alert" className={cn(toastClassName, "[body:has([data-slot=toast-viewport]_[data-slot=toast])_&]:[transform:translateY(calc(-1*var(--gap)-10%))_scale(0.9)]")}>
      <div data-slot="toast-content" className={toastContentClassName}>
        <ToastIcon type={type} />
        <div className={toastTextClassName}>
          <div data-slot="toast-title" className={toastTitleClassName}>{title}</div>
        </div>
        <Button {...toastCloseButton} data-slot="toast-close" aria-label={toastCloseLabel} className={toastCloseClassName} onClick={onClose}>
          {toastCloseIcon}
        </Button>
      </div>
    </div>
  </div>
)

`

export const patchToastStatic = (tree: Tree, path: string) => {
  const consts: string[] = []
  const edits: Edit[] = []
  const hoist = (name: string, value: string, from: Node, to: Node, use = name) => {
    consts.push(`const ${name} = ${value}`)
    edits.push([from.start, to.end, use])
  }
  const named = (node: Node | undefined, name: string) =>
    node?.type === "Identifier" && node.name === name
  const element = (tag: string) => {
    const found = elements(tree, tag)[0]
    if (!found) throw shapeChanged(`<${tag}>`, path)
    return found
  }
  const attribute = (el: Node, name: string) => {
    const value = el.openingElement.attributes.find((a: Node) => a.name?.name === name)?.value
    if (!value) throw shapeChanged(`${name} on <${tagName(el.openingElement.name)}>`, path)
    return value
  }
  const hoistString = (value: Node, name: string) => {
    if (named(value.expression, name)) return
    if (value.type !== "Literal") throw shapeChanged(`${name}'s string`, path)
    hoist(name, source(tree, value), value, value, `{${name}}`)
  }

  for (const [name, tag] of Object.entries(TOAST_CLASSES)) {
    const call = attribute(element(tag), "className").expression
    const args: Node[] = call?.callee?.name === "cn" ? call.arguments : []
    if (named(args[0], name)) continue
    const strings = args.slice(0, -1)
    if (
      !strings.length ||
      !named(args.at(-1), "className") ||
      strings.some((a) => a.type !== "Literal")
    )
      throw shapeChanged(`${tag}'s className as cn("...", className)`, path)
    const value =
      strings.length === 1
        ? source(tree, strings[0]!)
        : `cn(${strings.map((s) => source(tree, s)).join(", ")})`
    hoist(name, value, strings[0]!, strings.at(-1)!)
  }

  const title = elements(tree, "ToastTitle")[0]
  const text = title && tree.parent.get(title)
  if (text?.type !== "JSXElement") throw shapeChanged("<ToastTitle /> inside an element", path)
  hoistString(attribute(text, "className"), "toastTextClassName")

  const close = element("ToastPrimitive.Close")
  hoistString(attribute(close, "aria-label"), "toastCloseLabel")
  const fallback = close.children.find((c: Node) => c.expression?.operator === "??")?.expression
    .right
  if (!fallback) throw shapeChanged("`children ?? <icon />` in <ToastPrimitive.Close>", path)
  const icon = fallback.type === "ParenthesizedExpression" ? fallback.expression : fallback
  if (!named(icon, "toastCloseIcon")) {
    if (icon.type !== "JSXElement") throw shapeChanged("the close button's icon", path)
    hoist("toastCloseIcon", source(tree, icon), fallback, fallback)
  }
  const render = ancestors(tree, close)
    .find((a) => SCOPES.has(a.type))
    ?.params[0]?.properties?.find((p: Node) => p.key?.name === "render")?.value
  const attrs: Node[] = render?.right?.openingElement?.attributes ?? []
  if (!(attrs.length === 1 && named(attrs[0]!.argument, "toastCloseButton"))) {
    if (!attrs.length || attrs.some((a) => a.value?.type !== "Literal"))
      throw shapeChanged('ToastClose\'s `render = <Button variant="..." />` default', path)
    const props = attrs.map((a) => `${a.name.name}: ${source(tree, a.value)}`).join(", ")
    hoist(
      "toastCloseButton",
      `{ ${props} } as const`,
      attrs[0]!,
      attrs.at(-1)!,
      "{...toastCloseButton}",
    )
  }

  const manager = tree.program.body.find(
    (n: Node) => n.type === "VariableDeclaration" && named(n.declarations[0]?.id, "toast"),
  )
  if (!manager) throw shapeChanged("`const toast = ...`", path)
  if (consts.length) edits.push([manager.end, manager.end, `\n\n${consts.join("\n")}`])

  if (!tree.nodes.some((n) => n.type === "VariableDeclarator" && named(n.id, "ToastStatic"))) {
    const list = tree.program.body.find(
      (n: Node) => n.type === "ExportNamedDeclaration" && !n.declaration,
    )
    const provider = list?.specifiers.find((s: Node) => s.local.name === "ToastProvider")
    if (!provider) throw shapeChanged("ToastProvider in the export list", path)
    edits.push(
      [list.start, list.start, TOAST_STATIC],
      [provider.end, provider.end, ", ToastStatic"],
    )
  }
  return edits
}

const SUBSCRIBE_MOBILE = `const subscribeMobile = (onChange: () => void) => {
  const mql = window.matchMedia(\`(max-width: \${MOBILE_BREAKPOINT - 1}px)\`)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

`
const READ_MOBILE =
  "{\n  return React.useSyncExternalStore(subscribeMobile, () => window.innerWidth < MOBILE_BREAKPOINT, () => false)\n}"

// WHY: use-mobile.ts: the registry copies the breakpoint into state from an effect; useSyncExternalStore reads the media query itself, with false as the server's answer, as the effect's first render gave.
export const patchUseMobile = (tree: Tree, path: string): Edit[] => {
  if (tree.text.includes("useSyncExternalStore")) return []
  const fn = tree.nodes.find(
    (n) => n.type === "FunctionDeclaration" && n.id?.name === "useIsMobile",
  )
  const reads = fn ? source(tree, fn) : ""
  if (!fn || !reads.includes("React.useEffect(") || !reads.includes("window.matchMedia("))
    throw shapeChanged("useIsMobile's React.useEffect on window.matchMedia", path)
  const parent = tree.parent.get(fn)
  const statement = parent?.type === "ExportNamedDeclaration" ? parent : fn
  return [
    [statement.start, statement.start, SUBSCRIBE_MOBILE],
    [fn.body.start, fn.body.end, READ_MOBILE],
  ]
}

type Match =
  | { attribute?: string; element: string; kind: "jsx"; value?: string; within?: string }
  | { callee: string; kind: "call"; objectKeys?: Record<string, { atMostOneOf: string[] }> }

export type RegistryRule = {
  enforced?: boolean
  exempt?: string[]
  id: string
  match: Match
  message: string
  own: string[]
  piece: string
}

export const registryRules = async (root: string): Promise<RegistryRule[]> => {
  const {
    items,
  }: { items: { files?: { path: string }[]; meta?: { rules?: object[] }; name: string }[] } =
    await Bun.file(join(root, "registry.json")).json()
  return items.flatMap((item) =>
    (item.meta?.rules ?? []).map((rule) => ({
      ...(rule as Omit<RegistryRule, "own" | "piece">),
      own: (item.files ?? []).map((f) => f.path),
      piece: item.name,
    })),
  )
}

const READS: Record<Match["kind"], string[]> = {
  call: ["callee", "kind", "objectKeys"],
  jsx: ["attribute", "element", "kind", "value", "within"],
}

const jsxAncestors = (tree: Tree, node: Node) =>
  ancestors(tree, node).filter((a) => a.type === "JSXElement")

const component = (tree: Tree, node: Node) => {
  const top = ancestors(tree, node).findLast(
    (a) => a.type === "VariableDeclarator" || a.type === "FunctionDeclaration",
  )
  return top?.id?.name as string | undefined
}

// WHY: a computed key's value is unknown until the code runs, so it reads as no key rather than as its variable's spelling.
const keyName = (property: Node): string | undefined => {
  const key = property.key
  if (key?.type === "Literal" && typeof key.value === "string") return key.value
  return !property.computed && key?.type === "Identifier" ? key.name : undefined
}

export const matchRule = (tree: Tree, rule: Pick<RegistryRule, "exempt" | "id" | "match">) => {
  const { match } = rule
  const unread = Object.keys(match).filter((key) => !READS[match.kind]?.includes(key))
  if (unread.length)
    throw new Error(
      `registry: rule ${rule.id} uses ${unread.join(", ")}, which the check does not read`,
    )
  let hits: Node[] = []
  if (match.kind === "jsx")
    hits = elements(tree, match.element).filter((el) => {
      if (
        match.within &&
        !jsxAncestors(tree, el).some((a) => tagName(a.openingElement.name) === match.within)
      )
        return false
      if (!match.attribute) return true
      const attr = el.openingElement.attributes.find((a: Node) => a.name?.name === match.attribute)
      if (!attr) return false
      if (!match.value) return true
      const value = attr.value?.expression
      return value?.type === "JSXElement" && tagName(value.openingElement.name) === match.value
    })
  else
    hits = tree.nodes.filter((n) => {
      if (n.type !== "CallExpression" || source(tree, n.callee) !== match.callee) return false
      if (!match.objectKeys) return true
      const arg = n.arguments[0]
      if (arg?.type !== "ObjectExpression") return false
      return Object.entries(match.objectKeys).some(([key, { atMostOneOf }]) => {
        const value = arg.properties.find((p: Node) => keyName(p) === key)?.value
        if (value?.type !== "ObjectExpression") return false
        return (
          value.properties.filter((p: Node) => atMostOneOf.includes(keyName(p) ?? "")).length > 1
        )
      })
    })
  return hits.filter((hit) => !rule.exempt?.includes(component(tree, hit) ?? ""))
}

export const checkRegistry = async (root: string) => {
  const rules = (await registryRules(root)).filter((rule) => rule.enforced)
  const problems: string[] = []
  for (const dir of ["api/hono/src", "web/next/src"])
    for await (const rel of new Bun.Glob("**/*.{ts,tsx}").scan(join(root, dir))) {
      const path = `${dir}/${rel}`
      const mine = rules.filter((rule) => !rule.own.includes(path))
      if (!mine.length) continue
      const tree = parse(path, await Bun.file(join(root, path)).text())
      for (const rule of mine)
        for (const hit of matchRule(tree, rule))
          problems.push(
            `${path}:${tree.text.slice(0, hit.start).split("\n").length}: ${rule.message} (registry.json: ${rule.piece}, ${rule.id})`,
          )
    }
  return problems
}

if (import.meta.main) {
  const problems = await checkRegistry(join(import.meta.dir, "../../.."))
  for (const problem of problems) console.error(problem)
  if (problems.length) process.exit(1)
}
