import { site } from "@packages/config/site"

// WHY: an auth gate's fallback streams before the gate answers, so it reads nothing in the browser and names no area that a refused visitor could learn of.
export const LoadingScreen = () => {
  return (
    <div
      role="status"
      className="flex min-h-svh animate-in items-center justify-center p-6 delay-300 fill-mode-backwards fade-in"
    >
      <p aria-hidden="true" className="font-heading text-2xl font-bold">
        {site.name}
      </p>
      <span className="sr-only">Loading</span>
    </div>
  )
}
