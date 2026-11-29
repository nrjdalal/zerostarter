"use client"

import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

const AccessDialog = dynamic(() => import("./access-dialog").then((m) => m.AccessDialog), {
  ssr: false,
})

export function Access({ labelClassName }: { labelClassName?: string }) {
  const pathname = usePathname()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  return (
    <>
      <Button
        ref={triggerRef}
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
