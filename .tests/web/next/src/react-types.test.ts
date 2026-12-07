import { expect, test } from "bun:test"
import { createRequire } from "node:module"

const src = new URL("../../../../web/next/src/", import.meta.url).pathname
const shadcn = ["components/ui/", "hooks/use-mobile.ts", "lib/utils.ts"]
const react: object = createRequire(new URL("../../../../web/next/package.json", import.meta.url))(
  "react",
)

test("app code names React's types through the global React namespace, never an import", async () => {
  const offenders: string[] = []
  for await (const file of new Bun.Glob("**/*.{ts,tsx}").scan(src)) {
    if (shadcn.some((path) => file.startsWith(path))) continue
    const text = await Bun.file(src + file).text()
    for (const [, typeOnly, names] of text.matchAll(
      /import\s+(type\s+)?\{([^}]*)\}\s+from\s+"react"/g,
    )) {
      const types = names
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name && (name.startsWith("type ") || !(name in react)))
      if (typeOnly || types.length) offenders.push(file)
    }
  }
  expect(offenders).toEqual([])
})
