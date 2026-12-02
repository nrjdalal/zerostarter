"use client"

import { ClientOnly } from "@tanstack/react-router"
import { lazy, Suspense } from "react"

// The grain gradient and icon grid are purely decorative (aria-hidden, z-index:-1). Loading them client-only keeps the heavy WebGL loop and the full-page icon grid out of SSR and the initial hydration/network window, so they don't compete with the hero's first paint. The grain already fades in over ~1s, so its slightly later start is imperceptible.
const BackgroundGradient = lazy(() =>
  import("@/components/marketing/background-gradient").then((m) => ({
    default: m.BackgroundGradient,
  })),
)

const LandingBackground = lazy(() =>
  import("@/components/marketing/landing-background").then((m) => ({
    default: m.LandingBackground,
  })),
)

export function MarketingBackdrops() {
  return (
    <ClientOnly>
      <Suspense>
        <BackgroundGradient />
        <LandingBackground />
      </Suspense>
    </ClientOnly>
  )
}
