import { Node, Project, SyntaxKind } from "ts-morph"

import { vendorShadcnCss } from "@/shadcn-css"

// Re-applies every local override after `sync-shadcn.ts` wipes ui/ and re-scaffolds the app.
// Three strategies:
//   restore, files we own outright; shadcn's version carries nothing we want, so reset to HEAD.
//   patch  , registry components we extend; ts-morph locates the TSX nodes by shape (not text) so attribute/param reordering can't break them.
//   vendor , shadcn.css, the app's copy of shadcn/tailwind.css, rewritten from the package init installed (shadcn-css.ts).
// Each patch is idempotent and throws if its target is absent, so a shadcn shape change fails the sync loudly instead of silently dropping an override. A single bun fmt pass runs after.

const log = (msg: string) => console.log(`[shadcn-customize] ${msg}`)

const UI = "web/next/src/components/ui"
const CHECKBOX = `${UI}/checkbox.tsx`
const SPINNER = `${UI}/spinner.tsx`
const SIDEBAR = `${UI}/sidebar.tsx`
const GLOBALS = "web/next/src/app/globals.css"

// init/add re-scaffold these with shadcn defaults we keep none of: a next/font/google layout, a stripped utils.ts, catalog->pinned dep drift in web/next/package.json and bun.lock, and registry-declared deps nothing imports added to the root catalog (calendar's date-fns). Reset to HEAD; a dep a component really needs fails check-types and is bumped by hand.
const RESTORE = [
  "bun.lock",
  "package.json",
  "web/next/package.json",
  "web/next/src/app/layout.tsx",
  "web/next/src/lib/utils.ts",
]
const restore = Bun.spawnSync(["git", "checkout", "HEAD", "--", ...RESTORE], {
  stdin: "inherit",
  stdout: "inherit",
  stderr: "inherit",
})
if (restore.exitCode !== 0)
  throw new Error(`shadcn-customize: git checkout exited ${restore.exitCode}`)
log(`restored from HEAD: ${RESTORE.join(", ")}`)

const project = new Project({
  skipAddingFilesFromTsConfig: true,
  skipFileDependencyResolution: true,
})

// checkbox.tsx: indeterminate. UI SDK renders the indicator for checked OR indeterminate but sets data-indeterminate (never data-checked), so the registry's check-only indicator paints a partial selection as a check on an unfilled box; fill the box and swap the glyph to a minus. Both keyed off the data attribute rather than the prop, since UI SDK also derives the state itself for a parent checkbox in a group, where the prop is undefined.
const INDETERMINATE_CLASSES =
  "data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground dark:data-indeterminate:bg-primary"
const INDETERMINATE_ICON =
  '<>\n<RiCheckLine className="in-data-indeterminate:hidden" />\n<RiSubtractLine className="hidden in-data-indeterminate:block" />\n</>'

function patchCheckbox() {
  const sf = project.addSourceFileAtPath(CHECKBOX)
  const imp = sf.getImportDeclaration((d) => d.getModuleSpecifierValue() === "@remixicon/react")
  if (!imp)
    throw new Error(
      "shadcn-customize: @remixicon/react import not found in checkbox.tsx; shape changed",
    )
  if (!imp.getNamedImports().some((n) => n.getName() === "RiSubtractLine"))
    imp.addNamedImport({ name: "RiSubtractLine" })

  const root = sf
    .getDescendantsOfKind(SyntaxKind.JsxOpeningElement)
    .find((el) => el.getTagNameNode().getText() === "CheckboxPrimitive")
  if (!root)
    throw new Error(
      "shadcn-customize: <CheckboxPrimitive> not found in checkbox.tsx; shape changed",
    )
  const classes = root
    .getAttribute("className")
    ?.getFirstDescendantByKind(SyntaxKind.CallExpression)
    ?.getArguments()[0]
  if (!classes || !Node.isStringLiteral(classes))
    throw new Error('shadcn-customize: CheckboxPrimitive className is not cn("..."); shape changed')
  if (!classes.getLiteralValue().includes("data-indeterminate:bg-primary"))
    classes.setLiteralValue(`${classes.getLiteralValue()} ${INDETERMINATE_CLASSES}`)

  // the swapped-in markup still contains <RiCheckLine />, so check for the patch before the target
  if (!sf.getFullText().includes("in-data-indeterminate:")) {
    const icon = sf
      .getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement)
      .find((el) => el.getTagNameNode().getText() === "RiCheckLine")
    if (!icon)
      throw new Error("shadcn-customize: <RiCheckLine /> not found in checkbox.tsx; shape changed")
    icon.replaceWithText(INDETERMINATE_ICON)
  }
  sf.saveSync()
  log(`patched: ${CHECKBOX}`)
}

// spinner.tsx: type props off the Remixicon component (registry retypes to "svg").
function patchSpinner() {
  const sf = project.addSourceFileAtPath(SPINNER)
  const imp = sf.getImportDeclaration((d) => d.getModuleSpecifierValue() === "@remixicon/react")
  if (!imp)
    throw new Error(
      "shadcn-customize: @remixicon/react import not found in spinner.tsx; shape changed",
    )
  if (!imp.getNamedImports().some((n) => n.getName() === "RemixiconComponentType"))
    imp.addNamedImport({ name: "RemixiconComponentType", isTypeOnly: true })

  const refs = sf
    .getDescendantsOfKind(SyntaxKind.TypeReference)
    .filter((t) => t.getTypeName().getText() === "React.ComponentProps")
  const svg = refs.flatMap((t) => t.getTypeArguments()).find((a) => a.getText() === '"svg"')
  if (svg) svg.replaceWithText("RemixiconComponentType")
  else if (
    !refs.some((t) => t.getTypeArguments().some((a) => a.getText() === "RemixiconComponentType"))
  )
    throw new Error(
      'shadcn-customize: React.ComponentProps<"svg"> not found in spinner.tsx; shape changed',
    )
  sf.saveSync()
  log(`patched: ${SPINNER}`)
}

// sidebar.tsx: SidebarTrigger gains an optional children label, and SidebarMenuButton's tooltip turns off while the sidebar is expanded.
function patchSidebar() {
  const sf = project.addSourceFileAtPath(SIDEBAR)
  const binding = sf.getFunctionOrThrow("SidebarTrigger").getParameters()[0]?.getNameNode()
  if (!binding || !Node.isObjectBindingPattern(binding))
    throw new Error(
      "shadcn-customize: SidebarTrigger params are not an object pattern; shape changed",
    )
  if (!binding.getElements().some((e) => e.getName() === "children")) {
    if (!binding.getElements().some((e) => e.getDotDotDotToken()))
      throw new Error(
        "shadcn-customize: no `...props` rest in SidebarTrigger params; shape changed",
      )
    binding.replaceWithText(binding.getText().replace("...props", "children, ...props"))
  }

  const type = sf.getFunctionOrThrow("SidebarTrigger").getParameters()[0]?.getTypeNode()
  const BUTTON_PROPS = "React.ComponentProps<typeof Button>"
  const NODE_CHILDREN = `Omit<${BUTTON_PROPS}, "children"> & { children?: React.ReactNode }`
  if (type?.getText() === BUTTON_PROPS) type.replaceWithText(NODE_CHILDREN)
  else if (type?.getText() !== NODE_CHILDREN)
    throw new Error(`shadcn-customize: SidebarTrigger props are not ${BUTTON_PROPS}; shape changed`)

  const icon = sf
    .getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement)
    .find((el) => el.getTagNameNode().getText() === "RiSideBarLine")
  if (!icon)
    throw new Error("shadcn-customize: <RiSideBarLine /> not found in sidebar.tsx; shape changed")
  const already = icon
    .getParentIfKind(SyntaxKind.JsxElement)
    ?.getJsxChildren()
    .some((c) => Node.isJsxExpression(c) && c.getExpression()?.getText() === "children")
  if (!already) sf.insertText(icon.getEnd(), "\n{children}")

  // WHY: the registry hides SidebarMenuButton's tooltips in an expanded sidebar with `hidden` on TooltipContent, but UI SDK removes that attribute itself on open and leaves React to restore it on close, which a prop pinned to true never does. `disabled` on the Tooltip stops it opening instead, and a controlled `open` closes one already open when the sidebar expands, since `disabled` alone leaves it open.
  const button = sf.getFunctionOrThrow("SidebarMenuButton")
  const content = button
    .getDescendantsOfKind(SyntaxKind.JsxSelfClosingElement)
    .find((el) => el.getTagNameNode().getText() === "TooltipContent")
  const tooltip = content?.getParentIfKind(SyntaxKind.JsxElement)?.getOpeningElement()
  if (!content || tooltip?.getTagNameNode().getText() !== "Tooltip")
    throw new Error(
      "shadcn-customize: <Tooltip><TooltipContent /></Tooltip> not found in SidebarMenuButton; shape changed",
    )
  const hidden = content.getAttribute("hidden")
  if (hidden && Node.isJsxAttribute(hidden)) {
    const initializer = hidden.getInitializer()
    const expression = Node.isJsxExpression(initializer)
      ? initializer.getExpression()?.getText()
      : undefined
    if (!expression)
      throw new Error("shadcn-customize: TooltipContent's hidden is not {condition}; shape changed")
    const sidebar = button.getStatements().findIndex((st) => st.getText().includes("useSidebar()"))
    if (sidebar === -1)
      throw new Error(
        "shadcn-customize: useSidebar() not found in SidebarMenuButton; shape changed",
      )
    hidden.remove()
    tooltip.addAttributes([
      { name: "disabled", initializer: "{hide}" },
      { name: "open", initializer: "{open}" },
      { name: "onOpenChange", initializer: "{setOpen}" },
    ])
    button.insertStatements(sidebar + 1, [
      `const hide = ${expression}`,
      "const [open, setOpen] = React.useState(false)",
      "if (hide && open) setOpen(false)",
    ])
  } else if (!tooltip.getAttribute("disabled"))
    throw new Error(
      "shadcn-customize: SidebarMenuButton's tooltip has neither hidden nor disabled; shape changed",
    )
  sf.saveSync()
  log(`patched: ${SIDEBAR}`)
}

// globals.css: two brand overrides init reverts. --font-sans repoints at its own Inter variable; --sidebar gets hardcoded light/dark defaults where we flush it with --background (PR #566).
async function patchGlobals() {
  let css = await Bun.file(GLOBALS).text()

  const FONT_FROM = "--font-sans: var(--font-sans);"
  const FONT_TO = "--font-sans: var(--font-dm-sans), sans-serif;"
  if (css.includes(FONT_FROM)) css = css.replace(FONT_FROM, FONT_TO)
  else if (!css.includes(FONT_TO))
    throw new Error("shadcn-customize: --font-sans anchor not found in globals.css; shape changed")

  // one --sidebar line in :root, one in .dark; both flush to --background regardless of the default
  const SIDEBAR_LINE = /^(\s*)--sidebar: .+;$/gm
  const sidebarLines = css.match(SIDEBAR_LINE)
  if (!sidebarLines || sidebarLines.length !== 2)
    throw new Error(
      `shadcn-customize: expected 2 --sidebar lines in globals.css, found ${sidebarLines ? sidebarLines.length : 0}; shape changed`,
    )
  css = css.replace(SIDEBAR_LINE, "$1--sidebar: var(--background);")

  await Bun.write(GLOBALS, css)
  log(`patched: ${GLOBALS}`)
}

patchCheckbox()
patchSpinner()
patchSidebar()
await patchGlobals()
await vendorShadcnCss("web/next")
log("vendored: web/next/src/app/shadcn.css")
