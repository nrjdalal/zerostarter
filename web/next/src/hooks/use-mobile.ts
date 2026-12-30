import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

// WHY: the CSS `md:` is 48rem, which follows the browser's text size, so a width in px hides the sidebar
const MOBILE_QUERY = `(min-width: ${MOBILE_BREAKPOINT / 16}rem)`

const subscribeMobile = (onChange: () => void) => {
  const mql = window.matchMedia(MOBILE_QUERY)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

export const readIsMobile = () => !window.matchMedia(MOBILE_QUERY).matches

export const useIsMobile = () => {
  return useSyncExternalStore(subscribeMobile, readIsMobile, () => false)
}
