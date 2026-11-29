"use client"

import { useForesight } from "@foresightjs/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps } from "react"

export function ForesightLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter()
  const { elementRef } = useForesight<HTMLAnchorElement>({
    callback: () => router.prefetch(href),
    name: href,
  })

  return <Link {...props} href={href} ref={elementRef} prefetch={false} />
}
