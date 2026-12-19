import { useSyncExternalStore } from "react"

const MOBILE_BREAKPOINT = 768

const subscribeMobile = (onChange: () => void) => {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

export const useIsMobile = () => {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => false,
  )
}
