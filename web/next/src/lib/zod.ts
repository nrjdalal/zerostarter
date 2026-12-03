import { config } from "zod"

// WHY: before any schema is built, since Zod's JIT probes with new Function, which a CSP without 'unsafe-eval' reports. Every web file imports Zod from here, as .oxlintrc.jsonc enforces.
config({ jitless: true })

export * from "zod"
