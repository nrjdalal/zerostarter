"use client"

import { ForesightManager, useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

if (typeof window !== "undefined") ForesightManager.initialize({ touchDeviceStrategy: "viewport" })

const AccessDialog = dynamic(() => import("./access-dialog").then((m) => m.AccessDialog), {
  ssr: false,
})

export function Access({ labelClassName }: { labelClassName?: string }) {
  const pathname = usePathname()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const queryClient = useQueryClient()

  const { elementRef } = useForesight<HTMLButtonElement>({
    callback: () => {
      void import("./access-dialog").then((m) => m.warmAccess(queryClient))
    },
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
      {loaded && <AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
