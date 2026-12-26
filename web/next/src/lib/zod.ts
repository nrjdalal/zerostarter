import { config } from "zod/mini"

export const EMAIL_SHAPE = "Enter an email like you@example.com."
export const atMost = (maximum: unknown) => `Use ${maximum} characters or fewer.`
const EMPTY = "Fill this in."

// WHY: Mini ships no locale, so a rule with no words of its own takes one of these. Every web file but a docs collection imports Zod from here, as .oxlintrc.jsonc refuses a direct import.
config({
  customError: ({ code, input, maximum, minimum, origin }) => {
    if (code === "invalid_type" && (input ?? "") === "") return EMPTY
    if (origin === "string" && code === "too_small")
      return minimum === 1 ? EMPTY : `Use at least ${minimum} characters.`
    if (origin === "string" && code === "too_big") return atMost(maximum)
    return "Check this field."
  },
})

// WHY: `export *` lets the build drop the parts of Zod that no page uses, where a named re-export of z keeps all of it. A docs collection file imports @/lib/zod-content instead, since on Bun 1.4.x, which Vercel builds on, this form stops its build with `mini is not defined`.
export * from "zod/mini"
