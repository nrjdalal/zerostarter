import { customAlphabet } from "nanoid"

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

export const slugify = (value: string, id = 0) => {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return id ? base + "-" + customAlphabet(alphabet, id)() : base
}

// Shared nav active-state matcher. Default = exact path (or its trailing-slash form); { exact: false } also matches child paths, but only at a segment boundary, never a bare prefix.
export const isActive = (pathname: string | null, href: string, opts?: { exact?: boolean }) => {
  if (!pathname) return false
  const exact = !opts || opts.exact !== false
  if (exact) return pathname === href || pathname === href + "/"
  return pathname === href || pathname.startsWith(href + "/")
}
