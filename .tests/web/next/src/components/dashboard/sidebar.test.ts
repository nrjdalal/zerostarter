import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/dashboard/sidebar.tsx", import.meta.url),
).text()

test("the sidebar imports none of the create-organization dialog's form code", () => {
  for (const mod of ["@/components/ui/dialog", "@/lib/zod", "@tanstack/react-form"])
    expect(source.includes(`from "${mod}"`)).toBe(false)
})

describe("org switcher's saved org", () => {
  test("clears a saved org the user no longer belongs to, so the dashboard stops restoring it", () => {
    const clear = source.slice(source.indexOf("const clearStaleLastOrgId"))
    expect(clear).toContain("orgs.some((org) => org.id === saved)")
    expect(clear).toContain("max-age=0")
  })

  test("runs the check through useQuery once the org list loads, with no effect", () => {
    const switcher = source.slice(source.indexOf("export const OrgSwitcher = () =>"))
    expect(switcher).toContain("clearStaleLastOrgId(session.user.id, orgs)")
    expect(switcher).toContain("enabled: !!session?.user.id && !!orgs")
    expect(source).not.toContain("useEffect")
  })

  test("refreshes a session cache older than the server's restore, holding the switcher in its loading state", () => {
    const switcher = source.slice(source.indexOf("export const OrgSwitcher = () =>"))
    expect(switcher).toContain("enabled: !!session && !session.session.activeOrganizationId")
    expect(switcher).toContain("authClient.getSession({ query: { disableCookieCache: true } })")
    expect(switcher).toMatch(/const isOrgLoading = [^\n]*isRefreshingSession/)
  })
})

test("the org switcher warms the dialog's chunk on intent, never on render", async () => {
  const menu = await Bun.file(
    new URL(
      "../../../../../../web/next/src/components/shell/sidebar-dropdown-menu.tsx",
      import.meta.url,
    ),
  ).text()
  expect(source).toContain(
    `const loadCreateOrgDialog = () =>\n  import("@/components/dashboard/create-org-dialog").then((m) => ({ default: m.CreateOrgDialog }))`,
  )
  expect(source).toContain(`from "@foresightjs/react"`)
  expect(source).toContain(
    `useForesight<HTMLButtonElement>({\n    name: "create-org",\n    callback: loadCreateOrgDialog,\n  })`,
  )
  expect(source).toContain("triggerRef={warmCreateOrg}")
  expect(menu).toContain("ref={triggerRef}")
  expect(source).not.toContain("loadCreateOrgDialog()")
})

test("the dialog opens through its own lazy import when the warm never ran", () => {
  expect(source).toContain("lazy(withChunkReload(loadCreateOrgDialog))")
  expect(source).toContain("<Suspense>")
  expect(source).toContain("{createDialogLoaded && (")
})

test("the org switcher's loading state is a bare Spinner named Loading organization, read once", () => {
  const switcher = source.slice(source.indexOf("export const OrgSwitcher = () =>"))
  expect(switcher).not.toContain('isOrgLoading ? ""')
  expect(switcher).toContain(
    'isOrgLoading ? (\n            <Spinner aria-label="Loading organization" />\n',
  )
  expect(switcher).not.toContain("sr-only")
})

test("creating an org keeps the loading state until both refetches settle, as switching does", () => {
  const refetch = "await Promise.all([refetchOrgs(), refetchActiveOrg()])"
  expect(source.split(refetch).length - 1).toBe(2)
  expect(source).toContain("onCreated={async (organizationId) => {")
})
