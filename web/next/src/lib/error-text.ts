// WHY: a person reads only a sentence that this project wrote. A UserError holds one, and any other error goes to the console and shows a sentence from here.
export class UserError extends Error {}

// The most characters one error may have, with no name or number in it counted.
export const ERROR_TEXT_LIMIT = 48

export const NO_CONNECTION = "Can't reach the server. Check your connection."
export const OUR_FAULT = "Something went wrong. Try again."

// The sentence for a library's error, by its code or its status: one line here gives another code its own.
export const errorWords = new Map<unknown, string>([
  [401, "You are signed out. Sign in again."],
  [429, "Too many tries. Wait a minute."],
])

export const errorText = (error: unknown, fallback = OUR_FAULT): string => {
  if (error instanceof UserError) return error.message
  // oxlint-disable-next-line no-console
  console.error(error)
  const { code, status } = Object(error)
  return errorWords.get(code) ?? errorWords.get(status) ?? fallback
}
