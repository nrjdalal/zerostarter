import { expect, test } from "bun:test"

const src = new URL("../../../../web/next/src/", import.meta.url).pathname
const shadcn = ["components/ui/", "hooks/use-mobile.ts", "lib/utils.ts"]

test("app code names React's types through the global React namespace, never an import", async () => {
  const offenders: string[] = []
  for await (const file of new Bun.Glob("**/*.{ts,tsx}").scan(src)) {
    if (shadcn.some((path) => file.startsWith(path))) continue
    const text = await Bun.file(src + file).text()
    for (const [, typeOnly, names] of text.matchAll(
      /import\s+(type\s+)?\{([^}]*)\}\s+from\s+"react"/g,
    ))
      if (typeOnly || /(^|[\s,])type\s/.test(names)) offenders.push(file)
  }
  expect(offenders).toEqual([])
})
