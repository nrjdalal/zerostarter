import { describe, expect, test } from "bun:test"

import {
  parse,
  patchButton,
  patchCheckbox,
  patchSidebar,
  patchSpinner,
  splice,
} from "../../../../packages/scripts/src/shadcn-conform"
import type { Edit, Tree } from "../../../../packages/scripts/src/shadcn-conform"

const PATH = "file.tsx"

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

const patch = (step: (tree: Tree, path: string) => Edit[], text: string) =>
  splice(text, step(parse(PATH, text), PATH))

describe("patches", () => {
  test("patchButton wires Base UI's render prop once", () => {
    const raw = [
      "function Button({ className, ...props }: Props) {",
      '  return <ButtonPrimitive data-slot="button" {...props} />',
      "}",
    ].join("\n")
    const once = patch(patchButton, raw)
    expect(once).toBe(
      [
        "function Button({ className, render, ...props }: Props) {",
        '  return <ButtonPrimitive data-slot="button" nativeButton={!render} render={render} {...props} />',
        "}",
      ].join("\n"),
    )
    expect(patch(patchButton, once)).toBe(once)
    expect(() => patch(patchButton, "function Button() {}")).toThrow("shape changed")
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

  test("patchSidebar gives SidebarTrigger a children label once", () => {
    const raw = [
      "function SidebarTrigger({ onClick, ...props }: Props) {",
      "  return <Button {...props}><RiSideBarLine /></Button>",
      "}",
    ].join("\n")
    const once = patch(patchSidebar, raw)
    expect(once).toBe(
      [
        "function SidebarTrigger({ onClick, children, ...props }: Props) {",
        "  return <Button {...props}><RiSideBarLine />",
        "{children}</Button>",
        "}",
      ].join("\n"),
    )
    expect(patch(patchSidebar, once)).toBe(once)
    expect(() => patch(patchSidebar, raw.replace("RiSideBarLine", "RiMenuLine"))).toThrow(
      "shape changed",
    )
  })
})
