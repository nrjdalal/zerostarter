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
  test("reads ?error in render and raises the app's own toast from a ref callback, with no new effect", () => {
    expect(shell).toContain(`const failed = searchParams.has("error")`)
    expect(shell).toContain("{failed && <span hidden ref={showFailed} />}")
    expect(shell).toContain("useToastManager()")
    expect(shell).toContain(`const SIGN_IN_FAILED = "signin-failed"`)
    expect(shell).toContain("id: SIGN_IN_FAILED")
    expect(shell).toContain("timeout: 0")
    expect(shell).toContain("Sign-in failed. Please try again.")
    expect(shell.match(/useEffect\(/g)?.length).toBe(2)
    for (const gone of [
      "window.history.replaceState",
      "toast.add(",
      "fixed inset-x-4",
      "@/components/ui/alert",
    ])
      expect(shell).not.toContain(gone)
  })

  test("the app's pages sit inside the toast provider, so the navbar can add to its store", async () => {
    const providers = await Bun.file(
      new URL("../../../../../../web/next/src/app/providers.tsx", import.meta.url),
    ).text()
    expect(providers).toContain("<Toaster>{children}</Toaster>")
  })

  test("leaves the dialog closed until a click, so the page behind it hydrates as rendered", () => {
    expect(shell).toContain("open={open}")
    expect(shell).not.toContain("open || failed")
  })

  test("clears the error from the address when the toast closes, and closes it on the next Login click", () => {
    expect(shell).toContain("onClose: clearError")
    expect(shell).toContain(`rest.delete("error")`)
    expect(shell).toContain(`rest.delete("error_description")`)
    expect(shell).toContain("router.replace(")
    expect(shell).toContain("if (failed) close(SIGN_IN_FAILED)")
  })
})

describe("base-ui's toast store, as the fix relies on it", async () => {
  const web = new URL("../../../../../../web/next/", import.meta.url).pathname
  const entry = Bun.resolveSync("@base-ui/react/toast", web)
  const { ToastStore } = await import(entry.replace(/index\.m?js$/, "store.mjs"))
  const store = () =>
    new ToastStore({
      focused: false,
      hovering: false,
      isWindowFocused: true,
      limit: 3,
      prevFocusElement: null,
      timeout: 5000,
      toasts: [],
      viewport: null,
    })

  test("a second add with the same id leaves one toast, so Strict Mode's second ref call is a no-op", () => {
    const s = store()
    const toast = {
      id: "signin-failed",
      title: "Sign-in failed. Please try again.",
      timeout: 0,
      type: "error",
    }
    s.addToast(toast)
    s.addToast(toast)
    expect(s.state.toasts).toHaveLength(1)
    const plain = store()
    plain.addToast({ title: "x" })
    plain.addToast({ title: "x" })
    expect(plain.state.toasts).toHaveLength(2)
  })

  test("closing the toast calls its onClose once, which clears the address", () => {
    const s = store()
    let closes = 0
    s.addToast({ id: "signin-failed", title: "x", onClose: () => closes++, timeout: 0 })
    const doc = globalThis.document
    Object.assign(globalThis, { document: { activeElement: null } })
    try {
      s.closeToast("signin-failed")
      s.closeToast("signin-failed")
    } finally {
      Object.assign(globalThis, { document: doc })
    }
    expect(closes).toBe(1)
  })
})
