import { config } from "zod/mini"

// WHY: Mini ships no locale, so a rule with no words of its own takes one of these. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config({
  customError: ({ code, input, maximum, minimum, origin }) => {
    if (code === "invalid_type" && (input ?? "") === "") return "Fill this in."
    if (origin === "string" && code === "too_small")
      return minimum === 1 ? "Fill this in." : `Use at least ${minimum} characters.`
    if (origin === "string" && code === "too_big") return `Use ${maximum} characters or fewer.`
    return "Check this field."
  },
})

// WHY: a named re-export, since Bun.build drops the binding of `export *` from an external module (fixed in Bun 1.5, but Vercel still builds on 1.4.x) and fumadocs-mdx bundles src/lib/source.ts with it on Bun.
export { z } from "zod/mini"
