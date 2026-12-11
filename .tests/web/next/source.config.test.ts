import { describe, expect, test } from "bun:test"

import { join } from "pathe"

// WHY: Fumadocs keeps one Shiki highlighter per process, so the render runs in a child where no other test has loaded a language or set the clock.
const rendered = (async () => {
  const child = Bun.spawn(["bun", join(import.meta.dir, "source.config.render.ts")], {
    env: { ...process.env, SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
  })
  return JSON.parse(await new Response(child.stdout).text()) as Record<
    "fast" | "nested" | "slow" | "tokens",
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
  test("a docs code sample keeps every colour when a line is slow to highlight", async () => {
    const { fast, slow } = await rendered
    expect(slow).toEqual(fast)
  })

  test("a markdown sample colours its nested fences on a page with no block in their languages", async () => {
    const { nested } = await rendered
    expect(nested).toContain("--shiki-light:#6F42C1;--shiki-dark:#B392F0 bun")
    expect(nested).toContain('--shiki-light:#005CC5;--shiki-dark:#79B8FF "name"')
  })

  test("every token in a sample, the comment included, reads at 4.5:1 or more on the block in both themes", async () => {
    const { tokens } = await rendered
    expect(tokens.some((span) => span.endsWith(" // a comment"))).toBe(true)
    for (const span of tokens) {
      const [, light, dark] =
        span.match(/--shiki-light:(#[0-9A-Fa-f]{6});--shiki-dark:(#[0-9A-Fa-f]{6})/) ?? []
      expect(`${span} ${contrast(light, BLOCK.light) >= 4.5}`).toBe(`${span} true`)
      expect(`${span} ${contrast(dark, BLOCK.dark) >= 4.5}`).toBe(`${span} true`)
    }
  })
})
