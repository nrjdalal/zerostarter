"use client"

import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps } from "react"

// WHY: asks for the whole page as the mouse or Tab reaches the link, not on a tap, which navigates anyway, and not for a reader who saves data
export const WarmLink = ({
  href,
  onFocus,
  onPointerEnter,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: Route }) => {
  const router = useRouter()
  const warm = () => {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (!connection?.saveData) router.prefetch(href, { kind: "full" })
  }
  return (
    <Link
      {...props}
      href={href}
      onFocus={(e) => {
        onFocus?.(e)
        if (e.currentTarget.matches(":focus-visible")) warm()
      }}
      onPointerEnter={(e) => {
        onPointerEnter?.(e)
        if (e.pointerType === "mouse") warm()
      }}
    />
  )
}
