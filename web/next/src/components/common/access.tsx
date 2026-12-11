"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { useToastManager } from "@/components/ui/toast"

const AccessDialog = dynamic(() => import("./access-dialog").then((m) => m.AccessDialog), {
  ssr: false,
})

const SIGN_IN_FAILED = "signin-failed"

export const Access = ({ labelClassName }: { labelClassName?: string }) => {
  const pathname = usePathname()
  const router = useRouter()
  const { add, close } = useToastManager()
  const searchParams = useSearchParams()
  const failed = searchParams.has("error")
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

  const clearError = useCallback(() => {
    const rest = new URLSearchParams(window.location.search)
    rest.delete("error")
    rest.delete("error_description")
    const path = window.location.pathname
    router.replace(rest.size ? `${path}?${rest}` : path, { scroll: false })
  }, [router])

  const showFailed = useCallback(
    (node: HTMLSpanElement | null) => {
      if (node)
        add({
          id: SIGN_IN_FAILED,
          title: "Sign-in failed. Please try again.",
          onClose: clearError,
          timeout: 0,
          type: "error",
        })
    },
    [add, clearError],
  )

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
          if (failed) close(SIGN_IN_FAILED)
          setLoaded(true)
          setOpen(true)
        }}
      >
        <span className={labelClassName}>Login</span>
      </Button>
      {failed && <span hidden ref={showFailed} />}
      {loaded && <AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
