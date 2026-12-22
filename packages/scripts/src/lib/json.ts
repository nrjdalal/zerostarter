export type Json = { [key: string]: unknown }

export const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const merge = (base: Json, patch: Json): Json => {
  const out: Json = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key]
    else out[key] = isObject(value) && isObject(out[key]) ? merge(out[key], value) : value
  }
  return out
}

export const sortKeys = (value: Json): Json =>
  Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))

// WHY: order-blind, so the formatter's layout and key order are never drift.
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v) => (isObject(v) ? sortKeys(v) : v))

export const readJson = async (path: string): Promise<Json | undefined> => {
  try {
    return await Bun.file(path).json()
  } catch {
    return undefined
  }
}
