import { describe, expect, test } from "bun:test"

const read = (name: string) =>
  Bun.file(new URL(`../../../../../../web/next/src/components/common/${name}`, import.meta.url))

const shell = await read("access.tsx").text()

const HEAVY = [
  "@/components/ui/dialog",
  "@/components/ui/field",
  "@/components/ui/input",
  "@/lib/zod",
  "@tanstack/react-form",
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
  test("the shell warms the chunk and the providers query when ForesightJS predicts a click", () => {
    expect(shell.includes("useForesight")).toBe(true)
    expect(shell.includes("warmAccess")).toBe(true)
  })

  test("a touch device warms on a timer after load, not from a ForesightJS touch event", () => {
    expect(shell.includes("enabled: !touch")).toBe(true)
    expect(shell.includes("ForesightManager")).toBe(false)
    expect(shell.includes("(pointer: coarse)")).toBe(true)
    expect(shell.includes("requestIdleCallback")).toBe(true)
    expect(shell.includes("timeout: 1000")).toBe(true)
    expect(shell.includes("setTimeout(warm, 1000)")).toBe(true)
  })

  test("a pointer device keeps its hover and focus warm-up to ForesightJS alone", () => {
    for (const gone of ["onPointerEnter", "onFocus"]) expect(shell.includes(gone)).toBe(false)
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

describe("a failed sign-in", () => {
  test("reads ?error in render and shows the alert where the app's toasts sit, with no effect", async () => {
    const viewport = (
      await Bun.file(
        new URL("../../../../../../web/next/src/components/ui/toast.tsx", import.meta.url),
      ).text()
    ).match(/"(pointer-events-none fixed [^"]+)"/)?.[1]
    expect(viewport).toBeDefined()
    for (const cls of viewport!
      .split(" ")
      .filter((c) => !["pointer-events-none", "outline-none", "w-auto"].includes(c)))
      expect(shell).toContain(cls)
    expect(shell).toContain(`const failed = searchParams.has("error")`)
    expect(shell).toContain("{failed && (")
    expect(shell).toContain(`role="alert"`)
    expect(shell).toContain("RiCloseCircleLine")
    expect(shell).not.toContain("@/components/ui/alert")
    expect(shell).toContain("Sign-in failed. Please try again.")
    expect(shell.match(/useEffect\(/g)?.length).toBe(2)
    for (const gone of ["window.history.replaceState", "toast"]) expect(shell).not.toContain(gone)
  })

  test("leaves the dialog closed until a click, so the page behind it hydrates as rendered", () => {
    expect(shell).toContain("open={open}")
    expect(shell).not.toContain("open || failed")
  })

  test("clears the error from the address on dismiss and on the next Login click", () => {
    expect(shell).toContain(`rest.delete("error")`)
    expect(shell).toContain(`rest.delete("error_description")`)
    expect(shell).toContain("router.replace(")
    expect(shell).toContain("onClick={clearError}")
    expect(shell).toContain("if (failed) clearError()")
  })
})
