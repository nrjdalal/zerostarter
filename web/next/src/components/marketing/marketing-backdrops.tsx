"use client"

import dynamic from "next/dynamic"
import { useSyncExternalStore } from "react"

import { watchRest } from "@/components/marketing/watch-rest"

// The grain gradient and icon grid are purely decorative (aria-hidden, z-index:-1). Loading them client-only keeps the heavy WebGL loop and the full-page icon grid out of SSR and the initial hydration/network window, so they don't compete with the hero's first paint. The grain already fades in over ~1s, so its slightly later start is imperceptible.
const BackgroundGradient = dynamic(
  () =>
    import("@/components/marketing/background-gradient").then(
      (m) => m.BackgroundGradient,
      () => () => null,
    ),
  { ssr: false },
)

const LandingBackground = dynamic(
  () =>
    import("@/components/marketing/landing-background").then(
      (m) => m.LandingBackground,
      () => () => null,
    ),
  { ssr: false },
)

export const MarketingBackdrops = () => {
  const resting = useSyncExternalStore(
    watchRest,
    () => document.documentElement.hasAttribute("data-resting"),
    () => false,
  )

  return (
    <>
      <BackgroundGradient resting={resting} />
      <LandingBackground />
    </>
  )
}
