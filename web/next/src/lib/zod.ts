import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: Mini ships no locale, so en() keeps the default messages English. Every web file but a docs collection imports Zod from here, as .oxlintrc.jsonc refuses a direct import.
config(en())

// WHY: `export *` lets the build drop the parts of Zod that no page uses, where a named re-export of z keeps all of it. A docs collection file imports @/lib/zod-content instead, since on Bun 1.4.x, which Vercel builds on, this form stops its build with `mini is not defined`.
export * from "zod/mini"
