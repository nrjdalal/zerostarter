// WHY: the log needs the words, the cause and the stack of a database error, and never the values of its query.
const withoutValues = (value: unknown, depth = 0): unknown => {
  if (!(value instanceof Error)) return value
  const words = value.message.split("\nparams: ")[0].replace(/: "[^]*"/, "")
  const stack = (value.stack ?? value.message).replace(value.message, () => words)
  return value.cause && depth < 5
    ? `${stack}\ncaused by ${withoutValues(value.cause, depth + 1)}`
    : stack
}

export const logError = (...parts: unknown[]) =>
  console.error(...parts.map((part) => withoutValues(part)))
