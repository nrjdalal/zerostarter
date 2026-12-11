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
})
