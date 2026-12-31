import { headers } from "next/headers"

// WHY: the Host header names the page's own site, and Vercel can answer 421 when it is not the API's
export const forwardedHeaders = async () => {
  const forwarded = new Headers(await headers())
  forwarded.delete("host")
  return forwarded
}
