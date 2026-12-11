import { describe, expect, test } from "bun:test"

import { join } from "pathe"

// WHY: Fumadocs keeps one Shiki highlighter per process, so the render runs in a child where no other test has loaded a language or set the clock.
const rendered = (async () => {
  const child = Bun.spawn(["bun", join(import.meta.dir, "source.config.render.ts")], {
    env: { ...process.env, SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
  })
  return JSON.parse(await new Response(child.stdout).text()) as Record<
    "fast" | "nested" | "slow",
    string[]
  >
})()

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
})
