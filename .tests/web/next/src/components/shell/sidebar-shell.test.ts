import { describe, expect, test } from "bun:test"

const read = (path: string) =>
  Bun.file(new URL(`../../../../../../web/next/src/${path}`, import.meta.url)).text()

const shell = await read("components/shell/sidebar-shell.tsx")

describe("SidebarShellFrame", () => {
  test("takes the badge and home link alone and leaves every slot empty, so the frame holds no user data and no placeholder", () => {
    const frame = shell.slice(shell.indexOf("export const SidebarShellFrame"))
    expect(frame.slice(0, frame.indexOf("=> {"))).toMatch(
      /^export const SidebarShellFrame = \(\{ badge, homeHref \}/,
    )
    expect(frame).toContain("<SidebarShell badge={badge} homeHref={homeHref} footer={null}>")
    expect(frame).not.toContain("session")
    expect(shell).not.toContain("Skeleton")
  })

  test("is the fallback of both the dashboard's and the console's gate", async () => {
    expect(await read("app/(protected)/layout.tsx")).toContain(
      "<Suspense fallback={<SidebarShellFrame />}>",
    )
    expect(await read("app/(console)/console/layout.tsx")).toContain(
      '<Suspense fallback={<SidebarShellFrame badge="Console" homeHref="/console" />}>',
    )
  })
})
