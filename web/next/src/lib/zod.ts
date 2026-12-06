import { en } from "zod/locales"
import { config } from "zod/mini"

// WHY: before any schema is built, since Zod's JIT probes with new Function, which a CSP without 'unsafe-eval' reports. Mini ships no locale, so en() keeps the default messages English. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config({ ...en(), jitless: true })

export * from "zod/mini"
