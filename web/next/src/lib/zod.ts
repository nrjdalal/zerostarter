import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: Mini ships no locale, so en() keeps the default messages English. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config(en())

// WHY: a named re-export, since Bun.build drops the binding of `export *` from an external module (still so in Bun 1.4) and fumadocs-mdx bundles src/lib/source.ts with it on Bun.
export { z } from "zod/mini"
