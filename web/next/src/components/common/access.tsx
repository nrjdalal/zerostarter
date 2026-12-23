"use client"

import { useForesight } from "@foresightjs/react"
import { RiCloseCircleLine, RiCloseLine } from "@remixicon/react"
import { useQueryClient } from "@tanstack/react-query"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

const loadAccessDialog = () => import("./access-dialog")

export const Access = ({ labelClassName }: { labelClassName?: string }) => {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const failed = searchParams.has("error")
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<Awaited<ReturnType<typeof loadAccessDialog>>>()
  const queryClient = useQueryClient()

  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "login",
    callback: () => void loadAccessDialog().then((m) => m.warmAccess(queryClient)),
  })

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const clearError = () => {
    const rest = new URLSearchParams(searchParams)
    rest.delete("error")
    rest.delete("error_description")
    router.replace((rest.size ? `${pathname}?${rest}` : pathname) as Route, { scroll: false })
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
          setOpen(true)
          loadAccessDialog().then(setDialog, () => {
            setOpen(false)
            toast.add({
              title: "Failed to load. Please try again, or reload the page.",
              type: "error",
            })
          })
        }}
      >
        <span className={labelClassName}>Login</span>
      </Button>
      {failed && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-60 mx-auto flex max-w-sm items-center gap-3 rounded-2xl border bg-popover p-4 text-popover-foreground shadow-lg sm:right-4 sm:left-auto sm:mx-0 sm:w-full"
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
      {dialog && <dialog.AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
