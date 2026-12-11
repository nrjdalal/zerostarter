import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: Mini ships no locale, so en() keeps the default messages English. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config(en())

export * from "zod/mini"
