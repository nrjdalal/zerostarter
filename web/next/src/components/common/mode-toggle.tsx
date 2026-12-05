"use client"

import { RiMoonLine, RiSunLine } from "@remixicon/react"
import { usePreference } from "@ui-sdk/react/preferences"

import { Button } from "@/components/ui/button"
import { colorScheme } from "@/lib/color-scheme"

export function ModeToggle() {
  const { value: theme } = usePreference(colorScheme)
  const setTheme = (value: "system" | "light" | "dark") => {
    // WHY: no colour transition runs while the scheme flips, as next-themes' disableTransitionOnChange did; the attribute is set here, not left to Preferences' re-render, so the forced style pass sees it
    const style = document.head.appendChild(document.createElement("style"))
    style.textContent = "*,*::before,*::after{transition:none!important}"
    colorScheme.set(value)
    document.documentElement.setAttribute("data-color-scheme", value)
    void getComputedStyle(document.body).opacity
    setTimeout(() => style.remove(), 1)
  }

  const smartToggle = () => {
    /* The smart toggle by @nrjdalal */
    const prefersDarkScheme = window.matchMedia("(prefers-color-scheme: dark)").matches
    if (theme === "system") {
      setTheme(prefersDarkScheme ? "light" : "dark")
    } else if (
      (theme === "light" && !prefersDarkScheme) ||
      (theme === "dark" && prefersDarkScheme)
    ) {
      setTheme(theme === "light" ? "dark" : "light")
    } else {
      setTheme("system")
    }
  }

  return (
    <Button
      className="size-8 [&_svg]:size-4!"
      onClick={smartToggle}
      aria-label="Switch between system/light/dark version"
      size="sm"
      variant="outline"
    >
      <RiSunLine className="dark:hidden" aria-hidden="true" />
      <RiMoonLine className="hidden dark:block" aria-hidden="true" />
    </Button>
  )
}
