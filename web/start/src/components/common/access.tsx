"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import { useLocation } from "@tanstack/react-router"
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

const AccessDialog = lazy(() =>
  import("./access-dialog").then((m) => ({ default: m.AccessDialog })),
)

export function Access({ labelClassName }: { labelClassName?: string }) {
  const { pathname } = useLocation()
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
    callback: warm,
    enabled: !touch,
    name: "login",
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
      {loaded && (
        <Suspense>
          <AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />
        </Suspense>
      )}
    </>
  )
}
