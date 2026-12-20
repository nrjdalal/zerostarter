// WHY: a segment cannot start with a dot, so no key holds `..` or climbs out of its root
const SAFE_KEY = /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/

export const assertKey = (key: string) => {
  if (!SAFE_KEY.test(key)) throw new Error(`Invalid storage key: ${JSON.stringify(key)}`)
  return key
}
