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
const CHART = `${UI}/chart.tsx`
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

// sidebar.tsx: SidebarTrigger gains an optional children label.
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
  sf.saveSync()
  log(`patched: ${SIDEBAR}`)
}

// WHY: chart.tsx keys a series' dark colour on a .dark class the app never sets; key it on data-color-scheme, dark or system on a dark OS, as globals.css's dark variant does
const SYSTEM_DARK = '[data-color-scheme="system"]'
const CHART_RULE = "${prefix} [data-chart=${id}]"

function patchChart() {
  const sf = project.addSourceFileAtPath(CHART)
  const dark = sf
    .getVariableDeclarationOrThrow("THEMES")
    .getFirstDescendantByKind(SyntaxKind.ObjectLiteralExpression)
    ?.getProperty("dark")
    ?.getFirstDescendantByKind(SyntaxKind.StringLiteral)
  if (dark?.getLiteralValue() === ".dark") dark.setLiteralValue('[data-color-scheme="dark"]')
  else if (dark?.getLiteralValue() !== '[data-color-scheme="dark"]')
    throw new Error('shadcn-customize: THEMES.dark is not ".dark" in chart.tsx; shape changed')

  const rule = sf
    .getDescendantsOfKind(SyntaxKind.ArrowFunction)
    .find((fn) => fn.getParameters()[0]?.getText() === "[theme, prefix]")
  const body = rule?.getBody()
  if (body && Node.isTemplateExpression(body) && body.getText().includes(CHART_RULE)) {
    const template = body.getText().replace(CHART_RULE, "${selector} [data-chart=${id}]")
    body.replaceWithText(
      `{\nconst rule = (selector: string) => ${template}\nreturn theme === "dark" ? \`\${rule(prefix)}@media (prefers-color-scheme: dark) {\${rule('${SYSTEM_DARK}')}}\` : rule(prefix)\n}`,
    )
  } else if (!body || !body.getText().includes("prefers-color-scheme: dark"))
    throw new Error(
      "shadcn-customize: ChartStyle's ([theme, prefix]) => `...` rule not found in chart.tsx; shape changed",
    )
  sf.saveSync()
  log(`patched: ${CHART}`)
}

// globals.css: three overrides init reverts. --font-sans repoints at its own Inter variable; the dark tokens land in a .dark block where the app keys them on data-color-scheme; --sidebar gets hardcoded light/dark defaults where we flush it with --background (PR #566).
async function patchGlobals() {
  let css = await Bun.file(GLOBALS).text()

  const FONT_FROM = "--font-sans: var(--font-sans);"
  const FONT_TO = "--font-sans: var(--font-dm-sans), sans-serif;"
  if (css.includes(FONT_FROM)) css = css.replace(FONT_FROM, FONT_TO)
  else if (!css.includes(FONT_TO))
    throw new Error("shadcn-customize: --font-sans anchor not found in globals.css; shape changed")

  // WHY: init writes the dark tokens to a new .dark block, but the app keys dark mode on data-color-scheme: set each in :root's @variant dark, keeping the app's own (--success)
  const DARK = /^\.dark \{\n([\s\S]*?)^\}\n?/m
  const VARIANT = /^(:root \{\n {2}@variant dark \{\n)([\s\S]*?)(^ {2}\}\n\})/m
  const dark = css.match(DARK)
  if (dark) {
    if (!VARIANT.test(css))
      throw new Error(
        "shadcn-customize: :root's @variant dark block not found in globals.css; shape changed",
      )
    css = css.replace(DARK, "").replace(VARIANT, (_, open: string, body: string, close: string) => {
      for (const [, name, value] of dark[1]!.matchAll(/^\s*(--[\w-]+): (.+);$/gm)) {
        const line = new RegExp(`^(\\s*)${name}: .+;$`, "m")
        const set = `    ${name}: ${value};`
        body = line.test(body) ? body.replace(line, () => set) : `${body}${set}\n`
      }
      return open + body + close
    })
  }

  // one --sidebar line in :root, one in its @variant dark; both flush to --background regardless of the default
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
patchChart()
await patchGlobals()
await vendorShadcnCss("web/next")
log("vendored: web/next/src/app/shadcn.css")
