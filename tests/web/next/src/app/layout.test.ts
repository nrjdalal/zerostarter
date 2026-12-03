import { expect, test } from "bun:test"

const app = new URL("../../../../../web/next/src/app/", import.meta.url)
const read = (file: string) => Bun.file(new URL(file, app)).text()

test("the navbar renders from the layouts that show it, not from the root layout", async () => {
  expect(await read("layout.tsx")).not.toContain('from "@/components/common/navbar"')
  for (const group of ["(content)", "(marketing)", "waitlist"])
    expect(await read(`${group}/layout.tsx`)).toContain('from "@/components/common/navbar-layout"')
})
