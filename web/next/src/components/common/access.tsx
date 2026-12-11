"use client"

import { useForesight } from "@foresightjs/react"
import { RiCloseCircleLine, RiCloseLine } from "@remixicon/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { withChunkReload } from "@/lib/lazy"

const AccessDialog = dynamic(
  withChunkReload(() => import("./access-dialog").then((m) => m.AccessDialog)),
  { ssr: false },
)

export const Access = ({ labelClassName }: { labelClassName?: string }) => {
  const pathname = usePathname()
  const router = useRouter()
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

  const clearError = () => {
    const rest = new URLSearchParams(searchParams)
    rest.delete("error")
    rest.delete("error_description")
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false })
  }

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
          if (failed) clearError()
          setLoaded(true)
          setOpen(true)
        }}
      >
        <span className={labelClassName}>Login</span>
      </Button>
      {failed && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border bg-popover p-4 text-popover-foreground shadow-lg sm:right-4 sm:left-auto sm:mx-0 sm:w-full"
        >
          <RiCloseCircleLine className="size-4 shrink-0 text-destructive" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm font-medium">Sign-in failed. Please try again.</p>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Dismiss"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={clearError}
          >
            <RiCloseLine aria-hidden="true" />
          </Button>
        </div>
      )}
      {loaded && <AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
