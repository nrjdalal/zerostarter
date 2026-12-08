"use client"

import { useForesight } from "@foresightjs/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps } from "react"

export const ForesightLink = ({
  href,
  ref,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) => {
  const router = useRouter()
  const { elementRef } = useForesight<HTMLAnchorElement>({
    callback: () => router.prefetch(href),
    name: href,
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
