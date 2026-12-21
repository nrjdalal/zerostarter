import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../root"

// WHY: Fumadocs keeps one highlighter per process, so the render runs in a child where no other test has loaded a language.
const rendered = (async () => {
  const child = Bun.spawn([process.execPath, fromRoot(".tests/web/next/source.config.render.ts")], {
    env: { ...process.env, SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
  })
  return JSON.parse(await new Response(child.stdout).text()) as Record<
    "nested" | "tokens",
    string[]
  >
})()

// WHY: the code block's background in Fumadocs' neutral theme, read from the rendered page in each mode.
const BLOCK = { dark: "#191919", light: "#f1f1f1" }

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].toSorted((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe("web/next/source.config.ts", () => {
  test("a markdown sample colours its nested fences on a page with no block in their languages", async () => {
    const { nested } = await rendered
    expect(nested).toContain("--shiki-dark:#b392f0;--shiki-light:#6f42c1 bun ")
    expect(nested).toContain('--shiki-dark:#79b8ff;--shiki-light:#005cc5 "name"')
  })

  test("every token in a sample, punctuation and the comment included, reads at 4.5:1 or more on the block in both themes", async () => {
    const { tokens } = await rendered
    expect(tokens.some((span) => span.endsWith(" => "))).toBe(true)
    expect(tokens.some((span) => span.endsWith(" // a comment"))).toBe(true)
    for (const span of tokens) {
      const [, dark, light] =
        span.match(/--shiki-dark:(#[0-9a-f]{6});--shiki-light:(#[0-9a-f]{6})/) ?? []
      expect(`${span} ${contrast(light, BLOCK.light) >= 4.5}`).toBe(`${span} true`)
      expect(`${span} ${contrast(dark, BLOCK.dark) >= 4.5}`).toBe(`${span} true`)
    }
  })
})
