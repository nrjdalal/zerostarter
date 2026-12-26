// WHY: the log needs the reason, the cause and the stack of an error, and never a value that someone sent or the values of a query.
const withoutValues = (value: unknown, depth = 0): unknown => {
  const { cause, code, errors = [], issues, name, stack = "", status = code } = Object(value)
  if (!(value instanceof Error))
    return depth && typeof value === "object" ? (code ?? name ?? "an object") : value
  const { message } = value
  const reason = Array.isArray(issues)
    ? issues.map((issue) => `${issue.path?.join(".")} ${issue.code}`).join(", ")
    : message.split("\nparams: ")[0].replace(/: "[^]*"/, "") || status
  const frames = stack.replace(message, "").match(/\n +at [^]*/) ?? ""
  const causes = depth < 5 ? [cause].concat(errors).filter(Boolean) : []
  return [
    `${[name, reason].filter(Boolean).join(": ")}${frames}`,
    ...causes.map((each) => `caused by ${withoutValues(each, depth + 1)}`),
  ].join("\n")
}

export const logError = (...parts: unknown[]) =>
  console.error(...parts.map((part) => withoutValues(part)))
