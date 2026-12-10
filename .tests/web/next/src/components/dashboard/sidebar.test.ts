import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/dashboard/sidebar.tsx", import.meta.url),
).text()

describe("org switcher's saved org", () => {
  test("clears a saved org the user no longer belongs to, so the dashboard stops restoring it", () => {
    const effect = source.slice(source.indexOf("useEffect(() => {"))
    expect(effect).toContain("!orgs.some((org) => org.id === saved)")
    expect(effect).toContain("max-age=0")
  })
})
