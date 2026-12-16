import { describe, expect, test } from "bun:test"

import { join } from "pathe"

// WHY: Fumadocs keeps one highlighter per process, so the render runs in a child where no other test has loaded a language.
const rendered = (async () => {
  const child = Bun.spawn(["bun", join(import.meta.dir, "source.config.render.ts")], {
    env: { ...process.env, SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
  })
  return JSON.parse(await new Response(child.stdout).text()) as Record<
    "nested" | "tokens",
    string[]
  >
})()

// WHY: the code block's light background in Fumadocs' neutral theme, read from the rendered page.
const BLOCK_LIGHT = "#f1f1f1"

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

  test("every punctuation token in a sample reads at 4.5:1 or more on the light block", async () => {
    const { tokens } = await rendered
    const punctuation = tokens.filter((span) =>
      /^[^\w\s"'/]+\s*$/.test(span.slice(span.indexOf(" ") + 1)),
    )
    expect(punctuation.some((span) => span.endsWith(" => "))).toBe(true)
    for (const span of punctuation) {
      const [, light] = span.match(/--shiki-light:(#[0-9a-f]{6})/) ?? []
      expect(`${span} ${contrast(light, BLOCK_LIGHT) >= 4.5}`).toBe(`${span} true`)
    }
  })
})
