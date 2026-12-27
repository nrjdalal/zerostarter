import { customAlphabet } from "nanoid"

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

const generateId = (size: number) => {
  if (!size) return ""
  return customAlphabet(alphabet, size)()
}

export const slugify = (value: string, id = 0) => {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const suffix = generateId(id)
  return suffix ? base + "-" + suffix : base
}

// WHY: the browser encodes the address while docs.config.ts holds a page as typed, so isActive compares both decoded, and an address such as /docs/50% cannot be decoded.
const decodePath = (path: string) => {
  try {
    return decodeURI(path)
  } catch {
    return path
  }
}

// Shared nav active-state matcher. Default = exact path (or its trailing-slash form); { exact: false } also matches child paths, but only at a segment boundary, never a bare prefix.
export const isActive = (pathname: string | null, href: string, opts?: { exact?: boolean }) => {
  if (!pathname) return false
  const path = decodePath(pathname)
  const target = decodePath(href)
  const exact = !opts || opts.exact !== false
  if (exact) return path === target || path === target + "/"
  return path === target || path.startsWith(target + "/")
}
