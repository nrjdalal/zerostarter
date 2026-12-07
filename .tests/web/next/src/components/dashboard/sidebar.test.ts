import { expect, test } from "bun:test"

const shell = await Bun.file(
  new URL("../../../../../../web/next/src/components/dashboard/sidebar.tsx", import.meta.url),
).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of ["@/components/ui/dialog", "@tanstack/react-form", "zod"])
    expect(shell.includes(`from "${mod}"`)).toBe(false)
})

test("the org switcher warms the dialog's chunk on intent, never on render", async () => {
  const menu = await Bun.file(
    new URL(
      "../../../../../../web/next/src/components/shell/sidebar-dropdown-menu.tsx",
      import.meta.url,
    ),
  ).text()
  expect(shell).toContain(
    `function loadDialogCreateOrg() {\n  return import("@/components/dashboard/dialog-create-org")\n}`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    callback: loadDialogCreateOrg,\n    name: "create-org",\n  })`,
  )
  expect(shell).toContain("triggerRef={warmCreateOrg}")
  expect(menu).toContain("ref={triggerRef}")
  expect(shell.replace("function loadDialogCreateOrg()", "")).not.toContain("loadDialogCreateOrg()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(shell).toContain("lazy(loadDialogCreateOrg)")
  expect(shell).toContain("<Suspense>")
  expect(shell).toContain("{createDialogLoaded && (")
})
