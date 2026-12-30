import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import {
  parse,
  patchButton,
  patchCalendar,
  patchCheckbox,
  patchSidebar,
  patchSpinner,
  patchToast,
  patchUseMobile,
  shadcnPaths,
  splice,
  toArrow,
  uncomment,
  unnamespace,
} from "../../../../packages/scripts/src/shadcn-conform"
import type { Edit, Tree } from "../../../../packages/scripts/src/shadcn-conform"
import { fromRoot, web } from "../../../root"
import { tmpDir } from "../../../tmp"

const PATH = "file.tsx"

const all = (text: string, step: (path: string, text: string) => string | null) => {
  let count = 0
  for (let next = step(PATH, text); next !== null; next = step(PATH, text)) {
    text = next
    count++
  }
  return { count, text }
}

describe("splice", () => {
  test("applies edits from the last to the first, so each span reads the original text", () => {
    expect(
      splice("const a = b", [
        [0, 5, "let"],
        [10, 11, "c"],
        [9, 9, " "],
      ]),
    ).toBe("let a =  c")
  })

  test("refuses edits whose spans overlap", () => {
    expect(() =>
      splice("abcdef", [
        [0, 3, "x"],
        [2, 4, "y"],
      ]),
    ).toThrow("overlaps")
  })
})

describe("unnamespace", () => {
  test("turns a namespace into named imports, and a name used only as a type into import type", () => {
    const sf = [
      'import * as React from "react"',
      "export const Box = (props: React.ComponentProps<'div'>) => {",
      "  const [open] = React.useState(false)",
      "  return <React.Fragment>{open}</React.Fragment>",
      "}",
    ].join("\n")
    const done = all(sf, unnamespace)
    expect(done.count).toBe(1)
    expect(done.text).toBe(
      [
        'import { Fragment, useState } from "react"',
        'import type { ComponentProps } from "react"',
        "export const Box = (props: ComponentProps<'div'>) => {",
        "  const [open] = useState(false)",
        "  return <Fragment>{open}</Fragment>",
        "}",
      ].join("\n"),
    )
  })

  test("adds each name to an import the file already has from that module", () => {
    const sf = [
      'import type { Props } from "recharts"',
      'import * as Recharts from "recharts"',
      "export const C = (p: Props & Recharts.LegendProps) => <Recharts.Legend {...p} />",
    ].join("\n")
    const done = all(sf, unnamespace)
    expect(done.count).toBe(1)
    expect(done.text).toBe(
      [
        'import type { Props, LegendProps } from "recharts"',
        'import { Legend } from "recharts"',
        "export const C = (p: Props & LegendProps) => <Legend {...p} />",
      ].join("\n"),
    )
  })

  test("finds nothing to do in a file with named imports", () => {
    expect(unnamespace(PATH, 'import { useState } from "react"\nuseState(1)\n')).toBeNull()
  })

  test("refuses a namespace imported beside a default name", () => {
    expect(() =>
      unnamespace(PATH, 'import React, * as R from "react"\nR.useState(React)\n'),
    ).toThrow("imports a name beside a namespace")
  })

  test("refuses a namespace used whole", () => {
    expect(() =>
      unnamespace(PATH, 'import * as React from "react"\nexport const R = React\n'),
    ).toThrow("is used whole")
  })

  test("refuses a member whose name a local already takes", () => {
    expect(() =>
      unnamespace(PATH, 'import * as React from "react"\nconst useId = 1\nReact.useId()\nuseId\n'),
    ).toThrow("clashes with a local useId")
  })
})

describe("toArrow", () => {
  test("turns each function declaration into a const arrow, keeping export, async, generics and types", () => {
    const sf = [
      "export async function load<T>(id: string): Promise<T> {",
      "  function inner() {",
      "    return id",
      "  }",
      "  return inner() as T",
      "}",
    ].join("\n")
    const done = all(sf, toArrow)
    expect(done.count).toBe(2)
    expect(done.text).toBe(
      [
        "export const load = async <T,>(id: string): Promise<T> => {",
        "  const inner = () => {",
        "    return id",
        "  }",
        "  return inner() as T",
        "}",
      ].join("\n"),
    )
  })

  test("leaves a default-exported declaration, which func-style allows", () => {
    expect(toArrow(PATH, ["export default", "function Page() {}"].join(" "))).toBeNull()
  })

  test("refuses a declaration its own scope runs before it, since a const would not be ready", () => {
    expect(() => toArrow(PATH, "const value = make()\nfunction make() {\n  return 1\n}\n")).toThrow(
      "runs before its declaration",
    )
  })

  test("takes a declaration named earlier only in a type or inside another function", () => {
    const sf = [
      "type Props = Parameters<typeof make>",
      "const later = () => make()",
      "function make() {",
      "  return 1",
      "}",
    ].join("\n")
    expect(toArrow(PATH, sf)).not.toBeNull()
  })

  test("refuses a declaration that reads this", () => {
    expect(() => toArrow(PATH, "function bound() {\n  return this\n}\n")).toThrow(
      "reads this or arguments",
    )
  })
})

describe("uncomment", () => {
  test("drops every comment check-comments counts, in code and in JSX, and keeps directives and markers", () => {
    const sf = [
      "// a plain line",
      "const a = 1 // a trailing one",
      "/**",
      " * a block",
      " */",
      "// oxlint-disable-next-line no-console",
      "// WHY: a kept reason",
      "export const B = () => (",
      "  <div>",
      "    {/* a JSX one */}",
      "    {a}",
      "  </div>",
      ")",
    ].join("\n")
    const [out, count] = uncomment(PATH, sf)
    expect(count).toBe(4)
    expect(out).toBe(
      [
        "const a = 1",
        "// oxlint-disable-next-line no-console",
        "// WHY: a kept reason",
        "export const B = () => (",
        "  <div>",
        "    {a}",
        "  </div>",
        ")",
      ].join("\n"),
    )
  })

  test("drops a JSX container once when it holds two comments, and keeps the code after it", () => {
    const sf = "const A = () => (\n  <div>\n    {/* a */ /* b */}\n    <span />\n  </div>\n)\n"
    expect(uncomment(PATH, sf)).toEqual([
      "const A = () => (\n  <div>\n    <span />\n  </div>\n)\n",
      2,
    ])
  })

  test("drops every comment form at each place it can sit, keeping each token apart and each rendered space", () => {
    const jsx = (line: string) => `const A = () => (\n  <p>\n    ${line}\n  </p>\n)\n`
    const rows = [
      ["line comment at the end", "const a = 1 // c\nconst b = 2\n", "const a = 1\nconst b = 2\n"],
      ["line comment ending the file", "const a = 1 // c", "const a = 1"],
      ["line comment alone", "const a = 1\n  // c\nconst b = 2\n", "const a = 1\nconst b = 2\n"],
      [
        "block comment at the start",
        "const a = 1\n  /* c */ const b = 2\n",
        "const a = 1\n  const b = 2\n",
      ],
      ["block comment between words", "const x = typeof/* c */a\n", "const x = typeof a\n"],
      ["block comment between operators", "const x = a + /* c */+b\n", "const x = a + +b\n"],
      ["block comment between spaces", "const x = a /* c */ - b\n", "const x = a - b\n"],
      [
        "block comment on one line before code",
        "const f = () => {\n  return /* c */ 1\n}\n",
        "const f = () => {\n  return 1\n}\n",
      ],
      [
        "block comment across lines before code",
        "const f = () => {\n  return /* c\n  */ 1\n}\n",
        "const f = () => {\n  return\n1\n}\n",
      ],
      [
        "block comment at the end",
        "const a = 1 /* c */  \nconst b = 2\n",
        "const a = 1\nconst b = 2\n",
      ],
      ["block comment alone", "/* c */\nconst a = 1\n", "const a = 1\n"],
      ["JSX container at the start, a space after", jsx("{/* c */} hi"), jsx('{" "}hi')],
      ["JSX container at the start, no space", jsx("{/* c */}<i>y</i>"), jsx("<i>y</i>")],
      ["JSX container between text", jsx("ab{/* c */}cd"), jsx("abcd")],
      ["JSX container between spaces", jsx("ab {/* c */} cd"), jsx("ab  cd")],
      ["JSX container before a blank text", jsx("ab{/* c */}   {x}"), jsx("ab   {x}")],
      ["JSX container after an entity", jsx("&amp;{/* c */}x"), jsx("&amp;x")],
      [
        "JSX container between elements",
        jsx("<b>x</b> {/* c */}<i>y</i>"),
        jsx("<b>x</b> <i>y</i>"),
      ],
      ["JSX container at the end, a space before", jsx("hi {/* c */}"), jsx('hi{" "}')],
      ["JSX container at the end, no space", jsx("<b>x</b>{/* c */}"), jsx("<b>x</b>")],
      [
        "JSX container alone",
        "const A = () => (\n  <p>\n    {/* c */}\n    hi\n  </p>\n)\n",
        jsx("hi"),
      ],
    ]
    for (const [row, sf, out] of rows) expect([row, ...uncomment(PATH, sf!)]).toEqual([row, out, 1])
  })

  test("reads comments from the parser, so a // in JSX text stays as text", () => {
    const sf = "const A = () => <p>see a // b</p>\n"
    expect(uncomment(PATH, sf)).toEqual([sf, 0])
  })

  test("refuses a removal that would change the JSX text a line renders", () => {
    const rows = [
      ["a lone container between two text lines", "one\n    {/* c */}\n    two"],
      ["a container ending a text line before another", "one{/* c */}\n    two"],
      ["a container starting a text line after another", "one\n    {/* c */}two"],
      ["a container between two texts that join into an entity", "&am{/* c */}p;"],
      ["a container after a line feed reference", "x&#10;{/* c */}  y"],
      ["a container after a space reference that ends a text line", "x&#32;{/* c */}\n    y"],
      ["a container after a tab that ends a text line", "x\t{/* c */}\n    y"],
      ["a container before a line separator", "x{/* c */}\u2028 y"],
    ]
    for (const [row, line] of rows)
      expect(
        () => uncomment(PATH, `const A = () => (\n  <p>\n    ${line}\n  </p>\n)\n`),
        row,
      ).toThrow("shape changed")
  })
})

describe("shadcnPaths", () => {
  const web = tmpDir("shadcn-paths")

  test("reads each folder from components.json's aliases through tsconfig's paths", async () => {
    await Bun.write(
      join(web, "components.json"),
      JSON.stringify({
        aliases: { hooks: "@/hooks", lib: "@/lib", ui: "@/components/ui", utils: "@/lib/utils" },
        tailwind: { css: "src/app/globals.css" },
      }),
    )
    await Bun.write(
      join(web, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
    )
    expect(await shadcnPaths(web)).toEqual({
      components: join(web, "components.json"),
      css: join(web, "src/app/globals.css"),
      hooks: join(web, "src/hooks"),
      owned: [join(web, "src/hooks"), join(web, "src/lib"), join(web, "src/components/ui")],
      ui: join(web, "src/components/ui"),
      utils: join(web, "src/lib/utils"),
    })
  })

  test.each([
    ["the longest matching paths key", { "@/components/*": ["./kit/*"] }],
    ["an exact paths key before a wildcard one", { "@/components/ui": ["./kit/ui"] }],
  ])("takes %s, as TypeScript does", async (_, extra) => {
    await Bun.write(
      join(web, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"], ...extra } } }),
    )
    expect((await shadcnPaths(web)).ui).toBe(join(web, "kit/ui"))
  })
})

const patch = (step: (tree: Tree, path: string) => Edit[], text: string) =>
  splice(text, step(parse(PATH, text), PATH))

const SIDEBAR = [
  'import { useIsMobile } from "@/hooks/use-mobile"',
  "type SidebarContextProps = { isMobile: boolean; toggleSidebar: () => void }",
  "const SidebarContext = React.createContext<SidebarContextProps | null>(null)",
  "function useSidebar() {",
  "  const context = React.useContext(SidebarContext)",
  "  return context",
  "}",
  "function SidebarProvider({ ...props }: Props) {",
  "  const toggleSidebar = React.useCallback(() => isMobile ? openSheet() : open(), [isMobile, open])",
  "  const value = React.useMemo<SidebarContextProps>(() => ({ isMobile, toggleSidebar }), [isMobile, toggleSidebar])",
  '  return <div data-slot="sidebar-wrapper" {...props} />',
  "}",
  "function SidebarTrigger({ onClick, ...props }: Props) {",
  "  return <Button {...props}><RiSideBarLine /></Button>",
  "}",
]

const PASSING_LABEL =
  'function SidebarGroupLabel() { return cn("h-8 group-data-[collapsible=icon]:opacity-0 group-data-[collapsible=icon]:pointer-events-none") }'

describe("patches", () => {
  test("patchButton wires Base UI's render prop and the aria-disabled look once", () => {
    const raw = [
      'const buttonVariants = cva("inline-flex disabled:opacity-50")',
      "function Button({ className, ...props }: Props) {",
      '  return <ButtonPrimitive data-slot="button" {...props} />',
      "}",
    ].join("\n")
    const once = patch(patchButton, raw)
    expect(once).toBe(
      [
        'const buttonVariants = cva("inline-flex disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50")',
        "function Button({ className, render, ...props }: Props) {",
        '  return <ButtonPrimitive data-slot="button" nativeButton={!render} render={render} {...props} />',
        "}",
      ].join("\n"),
    )
    expect(patch(patchButton, once)).toBe(once)
    expect(() => patch(patchButton, "function Button() {}")).toThrow("shape changed")
    expect(() => patch(patchButton, raw.split("\n").slice(1).join("\n"))).toThrow("shape changed")
  })

  test("patchCheckbox fills the box and swaps the glyph for the indeterminate state once", () => {
    const raw = [
      'import { RiCheckLine } from "@remixicon/react"',
      'const C = () => <CheckboxPrimitive.Root className={cn("peer")}><RiCheckLine /></CheckboxPrimitive.Root>',
    ].join("\n")
    const once = patch(patchCheckbox, raw)
    expect(once).toContain('import { RiCheckLine, RiSubtractLine } from "@remixicon/react"')
    expect(once).toContain('className={cn("peer data-indeterminate:border-primary')
    expect(once).toContain('<RiSubtractLine className="hidden in-data-indeterminate:block" />')
    expect(patch(patchCheckbox, once)).toBe(once)
    expect(() => patch(patchCheckbox, raw.replaceAll("CheckboxPrimitive.Root", "Box"))).toThrow(
      "shape changed",
    )
  })

  test("patchCalendar passes the day button the ref that focuses it once", () => {
    const raw = [
      "function CalendarDayButton({ day, modifiers, ...props }: Props) {",
      "  const ref = React.useRef<HTMLButtonElement>(null)",
      "  React.useEffect(() => {",
      "    if (modifiers.focused) ref.current?.focus()",
      "  }, [modifiers.focused])",
      '  return (<Button variant="ghost" data-day={day.date} {...props} />)',
      "}",
    ].join("\n")
    const once = patch(patchCalendar, raw)
    expect(once).toBe(raw.replace("<Button variant", "<Button ref={ref} variant"))
    expect(patch(patchCalendar, once)).toBe(once)
    for (const [from, to] of [
      ["data-day", "data-date"],
      ["ref.current?.focus()", "focusDay()"],
    ] as const)
      expect(() => patch(patchCalendar, raw.replace(from, to))).toThrow("shape changed")
  })

  test("the committed calendar.tsx is patchCalendar's fixed point", async () => {
    const text = await Bun.file(fromRoot("web/next/src/components/ui/calendar.tsx")).text()
    expect(text).toContain("ref={ref}")
    expect(patch(patchCalendar, text)).toBe(text)
  })

  test("patchSpinner types the props off the Remixicon component once", () => {
    const raw = [
      'import { RiLoaderLine } from "@remixicon/react"',
      'const Spinner = (props: React.ComponentProps<"svg">) => <RiLoaderLine {...props} />',
    ].join("\n")
    const once = patch(patchSpinner, raw)
    expect(once).toBe(
      [
        'import { RiLoaderLine, type RemixiconComponentType } from "@remixicon/react"',
        "const Spinner = (props: React.ComponentProps<RemixiconComponentType>) => <RiLoaderLine {...props} />",
      ].join("\n"),
    )
    expect(patch(patchSpinner, once)).toBe(once)
    expect(() => patch(patchSpinner, raw.replace('"svg"', '"div"'))).toThrow("shape changed")
  })

  test("patchSidebar gives SidebarTrigger a children label, makes the page inert behind the mobile sheet and takes the width out of the context, once", () => {
    const raw = [...SIDEBAR, PASSING_LABEL].join("\n")
    const once = patch(patchSidebar, raw)
    expect(once).toBe(
      [
        'import { useIsMobile, readIsMobile } from "@/hooks/use-mobile"',
        "type SidebarContextProps = { toggleSidebar: () => void }",
        "const SidebarContext = React.createContext<SidebarContextProps | null>(null)",
        "function useSidebar() {",
        "  const context = React.useContext(SidebarContext)",
        "  return { ...context, isMobile: useIsMobile() }",
        "}",
        "function SidebarProvider({ ...props }: Props) {",
        "  const toggleSidebar = React.useCallback(() => readIsMobile() ? openSheet() : open(), [open])",
        "  const value = React.useMemo<SidebarContextProps>(() => ({ toggleSidebar }), [toggleSidebar])",
        '  return <div data-slot="sidebar-wrapper" inert={isMobile && openMobile} {...props} />',
        "}",
        "function SidebarTrigger({ onClick, children, ...props }: Props) {",
        "  return <Button {...props}><RiSideBarLine />",
        "{children}</Button>",
        "}",
        PASSING_LABEL,
      ].join("\n"),
    )
    expect(patch(patchSidebar, once)).toBe(once)
    expect(() => patch(patchSidebar, raw.replace("RiSideBarLine", "RiMenuLine"))).toThrow(
      "shape changed",
    )
    expect(() => patch(patchSidebar, raw.replace("sidebar-wrapper", "sidebar-shell"))).toThrow(
      "shape changed",
    )
    expect(() => patch(patchSidebar, raw.replace("({ isMobile, ", "({ "))).toThrow("shape changed")
  })

  test("patchSidebar lets the pointer through a collapsed group label once", () => {
    const label = [
      "function SidebarGroupLabel({",
      "  className,",
      "  render,",
      "  ...props",
      '}: useRender.ComponentProps<"div"> & React.ComponentProps<"div">) {',
      "  return useRender({",
      '    defaultTagName: "div",',
      '    props: mergeProps<"div">(',
      "      {",
      "        className: cn(",
      '          "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground/70 ring-sidebar-ring outline-hidden transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0",',
      "          className",
      "        ),",
      "      },",
      "      props",
      "    ),",
      "    render,",
      "    state: {",
      '      slot: "sidebar-group-label",',
      '      sidebar: "group-label",',
      "    },",
      "  })",
      "}",
    ]
    const raw = [...SIDEBAR, ...label].join("\n")
    const once = patch(patchSidebar, raw)
    const classes = once.match(/"flex h-8 shrink-0[^"]*"/)?.[0] ?? ""
    expect(classes).toContain("group-data-[collapsible=icon]:opacity-0")
    expect(classes.match(/group-data-\[collapsible=icon\]:pointer-events-none/g)?.length).toBe(1)
    expect(patch(patchSidebar, once)).toBe(once)
    expect(() =>
      patch(
        patchSidebar,
        raw.replace(
          "group-data-[collapsible=icon]:opacity-0",
          "group-data-[collapsible=icon]:hidden",
        ),
      ),
    ).toThrow("shape changed")
  })

  test("patchToast keeps Base UI from hiding the close button from a screen reader, and draws toasts above every z-50 layer, once", () => {
    const raw = [
      "const ToastViewport = ({ className, ...props }: Props) => (",
      '  <ToastPrimitive.Viewport className={cn("fixed bottom-4 z-50 mx-auto", className)} {...props} />',
      ")",
      "const ToastClose = ({ ...props }: Props) => (",
      '  <ToastPrimitive.Close data-slot="toast-close" aria-label="Close toast" {...props} />',
      ")",
    ].join("\n")
    const once = patch(patchToast, raw)
    expect(once).toBe(
      [
        "const ToastViewport = ({ className, ...props }: Props) => (",
        '  <ToastPrimitive.Viewport className={cn("fixed bottom-4 z-60 mx-auto", className)} {...props} />',
        ")",
        "const ToastClose = ({ ...props }: Props) => (",
        '  <ToastPrimitive.Close data-slot="toast-close" aria-label="Close toast" aria-hidden={undefined} {...props} />',
        ")",
      ].join("\n"),
    )
    expect(patch(patchToast, once)).toBe(once)
    for (const [from, to] of [
      ["ToastPrimitive.Close", "Close"],
      ["ToastPrimitive.Viewport", "Viewport"],
      ["z-50 ", ""],
    ] as const)
      expect(() => patch(patchToast, raw.replace(from, to))).toThrow("shape changed")
  })
})

describe("patchUseMobile", () => {
  const raw = [
    'import * as React from "react"',
    "",
    "const MOBILE_BREAKPOINT = 768",
    "",
    "export function useIsMobile() {",
    "  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)",
    "",
    "  React.useEffect(() => {",
    "    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)",
    "    const onChange = () => {",
    "      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)",
    "    }",
    '    mql.addEventListener("change", onChange)',
    "    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)",
    '    return () => mql.removeEventListener("change", onChange)',
    "  }, [])",
    "",
    "  return !!isMobile",
    "}",
    "",
  ].join("\n")

  test("reads the breakpoint through useSyncExternalStore in place of an effect, once", () => {
    const once = patch(patchUseMobile, raw)
    expect(once).toContain("React.useSyncExternalStore(subscribeMobile, readIsMobile, () => false)")
    expect(once).toContain("const MOBILE_QUERY = `(min-width: ${MOBILE_BREAKPOINT / 16}rem)`")
    expect(once).toContain("const mql = window.matchMedia(MOBILE_QUERY)")
    expect(once).toContain('mql.addEventListener("change", onChange)')
    expect(once).not.toContain("useEffect")
    expect(once).not.toContain("useState")
    expect(patch(patchUseMobile, once)).toBe(once)
    expect(() =>
      patch(patchUseMobile, raw.replace("React.useEffect", "React.useLayoutEffect")),
    ).toThrow("shape changed")
  })

  test("the committed use-mobile.ts is patchUseMobile's fixed point, with no effect", async () => {
    const path = fromRoot("web/next/src/hooks/use-mobile.ts")
    const text = await Bun.file(path).text()
    expect(patch(patchUseMobile, text)).toBe(text)
    expect(text).toContain("useSyncExternalStore")
    expect(text).not.toContain("useEffect")
  })

  test("the hook calls a screen a phone where the CSS does, at any text size", async () => {
    const text = await Bun.file(fromRoot("web/next/src/hooks/use-mobile.ts")).text()
    const js = new Bun.Transpiler({ loader: "ts" }).transformSync(
      text.replace(/^import .*$/m, "").replaceAll("export const", "const"),
    )
    const isMobile = (width: number, textSize: number) => {
      const asked = new Set<string>()
      const matchMedia = (query: string) => {
        asked.add(query)
        const rem = Number(/^\(min-width: ([\d.]+)rem\)$/.exec(query)?.[1])
        return { addEventListener() {}, matches: width >= rem * textSize, removeEventListener() {} }
      }
      const store = (subscribe: (run: () => void) => () => void, read: () => boolean) => {
        subscribe(() => {})()
        return read()
      }
      const answer = new Function("useSyncExternalStore", "window", `${js}\nreturn useIsMobile()`)(
        store,
        { innerWidth: width, matchMedia },
      )
      expect([...asked]).toEqual(["(min-width: 48rem)"])
      return answer
    }
    for (const textSize of [12, 16, 20, 24]) {
      expect(isMobile(48 * textSize - 1, textSize)).toBe(true)
      expect(isMobile(48 * textSize, textSize)).toBe(false)
    }
  })

  test("the hook renders false on the server, the width a first paint assumes", async () => {
    const { createElement: h } = await import(web.resolve("react"))
    const { renderToStaticMarkup } = await import(web.resolve("react-dom/server"))
    const { useIsMobile } = await import("../../../../web/next/src/hooks/use-mobile")
    const Probe = () => String(useIsMobile())
    expect(renderToStaticMarkup(h(Probe))).toBe("false")
  })
})
