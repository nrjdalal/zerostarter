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
    `const loadDialogCreateOrg = () =>\n  import("@/components/dashboard/dialog-create-org").then((m) => m.DialogCreateOrg)`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    callback: loadDialogCreateOrg,\n    name: "create-org",\n  })`,
  )
  expect(shell).toContain("triggerRef={warmCreateOrg}")
  expect(menu).toContain("ref={triggerRef}")
  expect(shell).not.toContain("loadDialogCreateOrg()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(shell).toContain(`import dynamic from "next/dynamic"`)
  expect(shell).toContain("const DialogCreateOrg = dynamic(loadDialogCreateOrg)")
  expect(shell).toContain("<Suspense>")
  expect(shell).toContain("{createDialogLoaded && (")
})
