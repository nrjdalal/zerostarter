"use client"

import { useForesight } from "@foresightjs/react"
import { createLink, useRouter } from "@tanstack/react-router"
import type { ComponentProps } from "react"

export const Link = createLink((p: ComponentProps<"a">) => <a {...p} aria-current={undefined} />)

export function ForesightLink({
  to,
  ref,
  ...props
}: Omit<ComponentProps<typeof Link>, "preload" | "to"> & { to: string }) {
  const router = useRouter()
  const { elementRef } = useForesight<HTMLAnchorElement>({
    callback: () => router.preloadRoute({ to }),
    name: to,
  })

  return (
    <Link
      {...props}
      to={to}
      ref={(node) => {
        elementRef(node)
        if (typeof ref === "function") ref(node)
        else if (ref) ref.current = node
      }}
      preload={false}
    />
  )
}
