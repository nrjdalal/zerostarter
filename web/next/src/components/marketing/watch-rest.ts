const REST_AFTER_MS = 30_000
// WHY: a touch arrives as pointerdown, and a return to the tab as visibilitychange
const SIGNS = ["keydown", "pointerdown", "pointermove", "scroll", "visibilitychange", "wheel"]

export const watchRest = (onChange: (resting: boolean) => void) => {
  let last = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const tell = (resting: boolean) => {
    document.documentElement.toggleAttribute("data-resting", resting)
    onChange(resting)
  }
  // WHY: a sign only notes the time, so a moving pointer restarts no timer
  const rest = () => {
    const left = last + REST_AFTER_MS - Date.now()
    timer = left > 0 ? setTimeout(rest, left) : undefined
    if (!timer) tell(true)
  }
  const wake = () => {
    last = Date.now()
    if (timer) return
    tell(false)
    timer = setTimeout(rest, REST_AFTER_MS)
  }
  wake()
  for (const sign of SIGNS) addEventListener(sign, wake, { capture: true, passive: true })
  return () => {
    clearTimeout(timer)
    for (const sign of SIGNS) removeEventListener(sign, wake, { capture: true })
    document.documentElement.removeAttribute("data-resting")
  }
}
