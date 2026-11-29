import { describe, expect, test } from "bun:test"

const read = (name: string) =>
  Bun.file(new URL(`../../../../../../web/next/src/components/common/${name}`, import.meta.url))

const shell = await read("access.tsx").text()

const HEAVY = [
  "@/components/ui/dialog",
  "@/components/ui/field",
  "@/components/ui/input",
  "@tanstack/react-form",
  "zod",
]

describe("the sign-in shell in the layout", () => {
  test("imports none of the dialog, form or query code", () => {
    for (const mod of HEAVY) expect(shell).not.toContain(`from "${mod}"`)
  })

  test("loads the dialog with next/dynamic", () => {
    expect(shell).toContain(`from "next/dynamic"`)
    expect(shell).toContain(`import("./access-dialog")`)
  })
})

describe("the warm-up", () => {
  test("the shell warms the chunk and the providers query when idle and on hover or focus", () => {
    expect(shell.includes("requestIdleCallback")).toBe(true)
    expect(shell.includes("onPointerEnter")).toBe(true)
    expect(shell.includes("onFocus")).toBe(true)
    expect(shell.includes("warmAccess")).toBe(true)
  })

  test("the dialog and the warm-up share one providers query", async () => {
    const dialog = await read("access-dialog.tsx").text()
    expect(dialog.includes("export const providersQuery")).toBe(true)
    expect(dialog.includes("useQuery(providersQuery)")).toBe(true)
    expect(dialog.includes("prefetchQuery(providersQuery)")).toBe(true)
  })
})

describe("the dialog chunk", () => {
  test("holds the form and the providers query", async () => {
    const dialog = await read("access-dialog.tsx").text()
    for (const mod of [...HEAVY, "@tanstack/react-query"])
      expect(dialog.includes(`from "${mod}"`)).toBe(true)
  })
})
