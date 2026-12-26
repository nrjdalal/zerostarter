import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const read = (name: string) => Bun.file(fromRoot(`web/next/src/components/common/${name}`))

const shell = await read("access.tsx").text()

const HEAVY = [
  "@/components/ui/dialog",
  "@/components/form/form",
  "@/lib/zod",
  "@tanstack/react-form",
]

describe("the sign-in shell in the layout", () => {
  test("imports none of the dialog, form or query code", () => {
    for (const mod of HEAVY) expect(shell).not.toContain(`from "${mod}"`)
  })
})

describe("the dialog chunk", () => {
  test("holds the form and the providers query", async () => {
    const dialog = await read("access-dialog.tsx").text()
    for (const mod of [...HEAVY, "@tanstack/react-query"])
      expect(dialog.includes(`from "${mod}"`)).toBe(true)
  })
})

describe("the sign-in options", () => {
  test("come from the providers query", async () => {
    expect(await read("access-dialog.tsx").text()).toContain("useQuery(providersQuery)")
  })
})

describe("a failed sign-in", () => {
  test("reads ?error in render and shows the alert where the app's toasts sit, with no effect", async () => {
    const viewport = (
      await Bun.file(fromRoot("web/next/src/components/ui/toast.tsx")).text()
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
    expect(shell.match(/useEffect\(/g)?.length).toBe(1)
    expect(shell).not.toContain("window.history.replaceState")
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
