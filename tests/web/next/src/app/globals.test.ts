import { expect, test } from "bun:test"
import { dirname, join } from "node:path"

const web = new URL("../../../../../web/next/", import.meta.url).pathname

type Rule = { decls: string[]; path: string[] }

const rules = (css: string): Rule[] => {
  const out: Rule[] = []
  const path: string[] = []
  const decls: string[][] = [[]]
  let buf = ""
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      path.push(buf.trim().replace(/\s+/g, " "))
      decls.push([])
      buf = ""
    } else if (char === ";") {
      decls.at(-1)!.push(buf.trim())
      buf = ""
    } else if (char === "}") {
      const own = decls.pop()!
      if (buf.trim()) own.push(buf.trim())
      out.push({ decls: own, path: [...path] })
      path.pop()
      buf = ""
    } else buf += char
  }
  return out
}

const withImports = async (file: string): Promise<string> => {
  const css = await Bun.file(file).text()
  const parts = await Promise.all(
    [...css.matchAll(/@import '(\.[^']+)';/g)].map((m) => withImports(join(dirname(file), m[1]!))),
  )
  return [css, ...parts].join("\n")
}

test("globals.css keys every Fumadocs .dark rule on data-color-scheme too", async () => {
  const css = dirname(Bun.resolveSync("fumadocs-ui/css/preset.css", web))
  const fumadocs = rules(
    (await withImports(join(css, "neutral.css"))) + (await withImports(join(css, "preset.css"))),
  )
  const light = new Set(fumadocs.filter((r) => r.path[0] === "@theme").flatMap((r) => r.decls))

  const ours = new Map<string, string[]>()
  for (const rule of rules(await Bun.file(join(web, "src/app/globals.css")).text())) {
    if (rule.path.at(-1) !== "@variant dark") continue
    for (const selector of rule.path.slice(0, -1).join(" ").split(","))
      ours.set(selector.trim(), [...(ours.get(selector.trim()) ?? []), ...rule.decls])
  }

  const dark = fumadocs.filter(
    (r) => r.path[0]?.startsWith(".dark") && !r.path[0].includes("#nd-sidebar") && r.decls.length,
  )
  expect(dark.length).toBeGreaterThan(0)
  for (const rule of dark) {
    const selector =
      rule.path
        .join(" ")
        .replace(/^\.dark( |$)/, "")
        .trim() || ":root"
    const missing = rule.decls.filter((d) => !light.has(d) && !ours.get(selector)?.includes(d))
    expect({ missing, selector }).toEqual({ missing: [], selector })
  }
})
