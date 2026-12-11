import { expect, test } from "bun:test"

const shell = await Bun.file(
  new URL("../../../../../../web/next/src/components/dashboard/sidebar.tsx", import.meta.url),
).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of ["@/components/ui/dialog", "@/lib/zod", "@tanstack/react-form"])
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
    `const loadCreateOrgDialog = () =>\n  import("@/components/dashboard/create-org-dialog").then((m) => ({ default: m.CreateOrgDialog }))`,
  )
  expect(shell).toContain(`from "@foresightjs/react"`)
  expect(shell).toContain(
    `useForesight<HTMLButtonElement>({\n    name: "create-org",\n    callback: loadCreateOrgDialog,\n  })`,
  )
  expect(shell).toContain("triggerRef={warmCreateOrg}")
  expect(menu).toContain("ref={triggerRef}")
  expect(shell).not.toContain("loadCreateOrgDialog()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(shell).toContain("lazy(loadCreateOrgDialog)")
  expect(shell).toContain("<Suspense>")
  expect(shell).toContain("{createDialogLoaded && (")
})
