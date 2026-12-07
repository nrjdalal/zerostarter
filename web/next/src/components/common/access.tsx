"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

const DialogAccess = dynamic(
  () => import("@/components/common/dialog-access").then((m) => m.DialogAccess),
  {
    ssr: false,
  },
)

export function Access({ labelClassName }: { labelClassName?: string }) {
  const pathname = usePathname()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const queryClient = useQueryClient()

  const { elementRef } = useForesight<HTMLButtonElement>({
    callback: () =>
      void import("@/components/common/dialog-access").then((m) => m.warmAccess(queryClient)),
    name: "login",
  })

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  return (
    <>
      <Button
        ref={(node) => {
          triggerRef.current = node
          elementRef(node)
        }}
        className="w-24"
        variant="outline"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setLoaded(true)
          setOpen(true)
        }}
      >
        <span className={labelClassName}>Login</span>
      </Button>
      {loaded && <DialogAccess open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
