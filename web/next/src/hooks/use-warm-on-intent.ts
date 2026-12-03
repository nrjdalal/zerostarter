import { useForesight } from "@foresightjs/react"
import { useEffect, useState } from "react"

export function useWarmOnIntent<T extends HTMLElement>(warm: () => void, name: string) {
  const [touch] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  )

  const { elementRef } = useForesight<T>({
    callback: warm,
    enabled: !touch,
    name,
  })

  useEffect(() => {
    if (!touch) return
    let cancel = () => {}
    const schedule = () => {
      const idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined
      if (idle) {
        const id = idle(warm, { timeout: 1000 })
        cancel = () => window.cancelIdleCallback(id)
      } else {
        const id = setTimeout(warm, 1000)
        cancel = () => clearTimeout(id)
      }
    }
    if (document.readyState === "complete") schedule()
    else window.addEventListener("load", schedule, { once: true })
    return () => {
      window.removeEventListener("load", schedule)
      cancel()
    }
  }, [touch, warm])

  return elementRef
}
