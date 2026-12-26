// WHY: a person reads only a sentence that this project wrote. A UserError holds one, and any other error goes to the console and shows a sentence from here.
import { SIGNED_OUT, TOO_MANY_TRIES } from "@packages/shared/errors"

import { OUR_FAULT, UserError } from "@/lib/user-error"

export { NO_CONNECTION, OUR_FAULT, UserError } from "@/lib/user-error"

export const STILL_SIGNED_IN = "You are still signed in. Try again."

// WHY: a name or a number in a sentence is not counted, since nobody here chooses it.
export const ERROR_TEXT_LIMIT = 48

// WHY: a project gives a library's code or status its own sentence with one line here.
export const errorWords = new Map<unknown, string>([
  [401, SIGNED_OUT],
  [429, TOO_MANY_TRIES],
])

export const errorText = (error: unknown, fallback = OUR_FAULT): string => {
  if (error instanceof UserError) return error.message
  // oxlint-disable-next-line no-console
  console.error(error)
  const { code, status } = Object(error)
  return errorWords.get(code) ?? errorWords.get(status) ?? fallback
}
