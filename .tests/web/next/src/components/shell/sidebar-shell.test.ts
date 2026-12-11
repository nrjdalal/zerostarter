import { describe, expect, test } from "bun:test"

const read = (path: string) =>
  Bun.file(new URL(`../../../../../../web/next/src/${path}`, import.meta.url)).text()

const shell = await read("components/shell/sidebar-shell.tsx")

describe("SidebarShellSkeleton", () => {
  test("takes the badge and home link alone, so the outline holds no user data", () => {
    const outline = shell.slice(shell.indexOf("export const SidebarShellSkeleton"))
    expect(outline.slice(0, outline.indexOf("=> {"))).toMatch(
      /^export const SidebarShellSkeleton = \(\{\s*badge,\s*homeHref,\s*\}/,
    )
    expect(outline).toContain("<SidebarShell")
    expect(outline).not.toContain("session")
  })

  test("is the fallback of both the dashboard's and the console's gate", async () => {
    expect(await read("app/(protected)/layout.tsx")).toContain(
      "<Suspense fallback={<SidebarShellSkeleton />}>",
    )
    expect(await read("app/(console)/console/layout.tsx")).toContain(
      '<Suspense fallback={<SidebarShellSkeleton badge="Console" homeHref="/console" />}>',
    )
  })
})
