import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: Mini ships no locale, so en() keeps the default messages English. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config(en())

// WHY: `export *` lets the build drop the parts of Zod that no page uses, where a named re-export of z keeps all of it.
export * from "zod/mini"
