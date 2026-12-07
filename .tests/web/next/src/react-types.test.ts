import { expect, test } from "bun:test"

const src = new URL("../../../../web/next/src/", import.meta.url).pathname
const shadcn = ["components/ui/", "hooks/use-mobile.ts", "lib/utils.ts"]

test("app code imports React's types by name, never through the global React namespace", async () => {
  const offenders: string[] = []
  for await (const file of new Bun.Glob("**/*.{ts,tsx}").scan(src)) {
    if (shadcn.some((path) => file.startsWith(path))) continue
    const text = await Bun.file(src + file).text()
    if (/\bReact\./.test(text)) offenders.push(file)
  }
  expect(offenders).toEqual([])
})
