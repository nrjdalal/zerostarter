"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { ToastStatic } from "@/components/ui/toast"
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

  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "login",
    callback: () => void import("./access-dialog").then((m) => m.warmAccess(queryClient)),
  })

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
        <ToastStatic type="error" title="Sign-in failed. Please try again." onClose={clearError} />
      )}
      {loaded && <AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
