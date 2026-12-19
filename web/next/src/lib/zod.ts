import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: Mini ships no locale, so en() keeps the default messages English; a string's length limits read in plain words here once, so a schema writes z.maxLength(n) and z.minLength(n) with no message of its own. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config({
  ...en(),
  customError: (issue) => {
    if (issue.code === "too_big" && issue.origin === "string")
      return `Use ${issue.maximum} characters or fewer.`
    if (issue.code === "too_small" && issue.origin === "string")
      return `Use ${issue.minimum} characters or more.`
  },
})

// WHY: a named re-export, since Bun.build drops the binding of `export *` from an external module (fixed in Bun 1.5, but Vercel still builds on 1.4.x) and fumadocs-mdx bundles src/lib/source.ts with it on Bun.
export { z } from "zod/mini"
