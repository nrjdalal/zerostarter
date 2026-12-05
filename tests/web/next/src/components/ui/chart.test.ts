import { expect, test } from "bun:test"

import { ChartStyle } from "../../../../../../web/next/src/components/ui/chart"

// WHY: react resolves from the web app, not from tests/
const web = new URL("../../../../../../web/next/", import.meta.url).pathname
const { createElement } = await import(Bun.resolveSync("react", web))
const { renderToStaticMarkup } = await import(Bun.resolveSync("react-dom/server", web))

type Rule = { decls: string[]; path: string[] }

const rules = (css: string): Rule[] => {
  const out: Rule[] = []
  const path: string[] = []
  const decls: string[][] = [[]]
  let buf = ""
  for (const char of css) {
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

const css = renderToStaticMarkup(
  createElement(ChartStyle, {
    config: { sales: { theme: { dark: "blue", light: "red" } } },
    id: "chart-t",
  }),
).replace(/^<style>|<\/style>$/g, "")

// WHY: a small cascade for the one property: of the rules whose media and attribute match, the most specific wins, then the last
const color = (scheme: "dark" | "light" | "system", os: "dark" | "light") => {
  let best: { at: number; specificity: number; value: string } | undefined
  rules(css).forEach((rule, at) => {
    const media = rule.path.filter((p) => p.startsWith("@media"))
    if (
      media.some((m) => m !== "@media (prefers-color-scheme: dark)") ||
      (media.length && os !== "dark")
    )
      return
    const selector = rule.path.at(-1)!
    const prefix = selector.replace(/ ?\[data-chart=chart-t\]$/, "")
    if (prefix === selector || (prefix && prefix !== `[data-color-scheme="${scheme}"]`)) return
    const decl = rule.decls.find((d) => d.startsWith("--color-sales:"))
    if (!decl) return
    const specificity = prefix ? 2 : 1
    if (
      !best ||
      specificity > best.specificity ||
      (specificity === best.specificity && at > best.at)
    )
      best = { at, specificity, value: decl.split(":")[1]!.trim() }
  })
  return best?.value
}

test("a chart series takes its dark colour under the dark scheme, explicit or system on a dark OS", () => {
  expect(color("dark", "light")).toBe("blue")
  expect(color("dark", "dark")).toBe("blue")
  expect(color("system", "dark")).toBe("blue")
})

test("a chart series keeps its light colour under the light scheme, explicit or system on a light OS", () => {
  expect(color("light", "dark")).toBe("red")
  expect(color("light", "light")).toBe("red")
  expect(color("system", "light")).toBe("red")
})

test("the light colour sits on the bare [data-chart] selector", () => {
  expect(rules(css).some((r) => r.path.length === 1 && r.path[0] === "[data-chart=chart-t]")).toBe(
    true,
  )
})
