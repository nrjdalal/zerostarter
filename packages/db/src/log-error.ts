// WHY: the log needs the reason, the cause and the stack of an error, so only the values of a query and a quoted value in the reason are taken out; the names in a Zod issue's path stay.
const withoutValues = (value: unknown, depth = 0): unknown => {
  const { cause, code, errors = [], issues, name, stack = "", status = code } = Object(value)
  if (!(value instanceof Error))
    return depth && typeof value === "object" ? (code ?? name ?? "an object") : value
  const { message } = value
  const reason = Array.isArray(issues)
    ? issues.map((issue) => `${issue.path?.join(".")} ${issue.code}`).join(", ")
    : message
        .replace(/(Failed query: [^]*?)\nparams: [^]*/, "$1")
        .replace(/(?::|(?<=\bvalue)) (["'])[^]*\1/, "") || status
  const frames = stack.replace(message, "").match(/\n +at [^]*/) ?? ""
  const causes = depth < 5 ? [cause].concat(errors).filter(Boolean) : []
  return [
    `${[name, reason].filter(Boolean).join(": ")}${frames}`,
    ...causes.map((each) => `caused by ${withoutValues(each, depth + 1)}`),
  ].join("\n")
}

export const logError = (...parts: unknown[]) =>
  console.error(...parts.map((part) => withoutValues(part)))
