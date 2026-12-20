"use client"

import { useForesight } from "@foresightjs/react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps } from "react"

export const ForesightLink = ({
  href,
  ref,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: Route }) => {
  const router = useRouter()
  const { elementRef } = useForesight<HTMLAnchorElement>({
    name: href,
    callback: () => router.prefetch(href),
  })

  return (
    <Link
      {...props}
      href={href}
      ref={(node) => {
        elementRef(node)
        if (typeof ref === "function") ref(node)
        else if (ref) ref.current = node
      }}
      prefetch={false}
    />
  )
}
