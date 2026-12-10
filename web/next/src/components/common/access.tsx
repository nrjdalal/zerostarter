"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

const AccessDialog = dynamic(() => import("./access-dialog").then((m) => m.AccessDialog), {
  ssr: false,
})

export const Access = ({ labelClassName }: { labelClassName?: string }) => {
  const pathname = usePathname()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const queryClient = useQueryClient()

  const warm = useCallback(() => {
    void import("./access-dialog").then((m) => m.warmAccess(queryClient))
  }, [queryClient])

  const [touch] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches,
  )

  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "login",
    callback: warm,
    enabled: !touch,
  })

  useEffect(() => {
    if (!touch) return
    let cancel = () => {}
    const schedule = () => {
      const idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined
      if (idle) {
        const id = idle(warm, { timeout: 1000 })
        cancel = () => window.cancelIdleCallback(id)
      } else {
        const id = setTimeout(warm, 1000)
        cancel = () => clearTimeout(id)
      }
    }
    if (document.readyState === "complete") schedule()
    else window.addEventListener("load", schedule, { once: true })
    return () => {
      window.removeEventListener("load", schedule)
      cancel()
    }
  }, [touch, warm])

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.searchParams.has("error")) return
    url.searchParams.delete("error")
    url.searchParams.delete("error_description")
    window.history.replaceState(null, "", url)
    toast.add({ title: "Sign-in failed. Please try again.", type: "error" })
  }, [])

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
