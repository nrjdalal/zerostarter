import { z } from "zod"

const base = process.env.SKIP_ENV_VALIDATION === "true"
const skipServer = base || process.env.SKIP_ENV_VALIDATION_SERVER === "true"

// Under a skip flag a missing or blank required var falls back to a shape-valid dummy so a build that lacks it still passes validation; without the flag it is left as-is and fails. Uses `||` so an empty string counts as absent, matching `emptyStringAsUndefined`. Server vars skip under the base flag or the server-scoped one (a web build sets the latter, having no server secrets); client vars skip only under the base flag, so a web build still validates the public vars it inlines and ships.
export function polyfillServer(value: string | undefined, dummy: string) {
  return value || (skipServer ? dummy : value)
}

export function polyfillClient(value: string | undefined, dummy: string) {
  return value || (base ? dummy : value)
}

// A security-critical server secret, never substituted with a dummy (unlike polyfillServer). Under a server skip flag its schema becomes optional so a tooling build passes without the secret; otherwise it stays required, so a missing secret fails closed at runtime instead of silently using a predictable constant. Pair with a raw `process.env` value in runtimeEnv (no polyfill).
export function serverSecret<T extends z.ZodTypeAny>(schema: T) {
  return skipServer ? schema.optional() : schema
}
