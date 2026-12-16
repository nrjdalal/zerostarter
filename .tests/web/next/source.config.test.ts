import { describe, expect, test } from "bun:test"

import { join } from "pathe"

// WHY: Fumadocs keeps one highlighter per process, so the render runs in a child where no other test has loaded a language.
const rendered = (async () => {
  const child = Bun.spawn(["bun", join(import.meta.dir, "source.config.render.ts")], {
    env: { ...process.env, SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
  })
  return JSON.parse(await new Response(child.stdout).text()) as Record<"nested", string[]>
})()

describe("web/next/source.config.ts", () => {
  test("a markdown sample colours its nested fences on a page with no block in their languages", async () => {
    const { nested } = await rendered
    expect(nested).toContain("--shiki-dark:#b392f0;--shiki-light:#6f42c1 bun ")
    expect(nested).toContain('--shiki-dark:#79b8ff;--shiki-light:#005cc5 "name"')
  })
})
