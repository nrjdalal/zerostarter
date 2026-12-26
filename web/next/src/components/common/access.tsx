"use client"

import { useForesight } from "@foresightjs/react"
import { useQueryClient } from "@tanstack/react-query"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { lazy, Suspense, useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

const loadAccessDialog = () => import("./access-dialog")
// WHY: a lost file must leave the page as it is, where React.lazy alone would show the error page.
const AccessError = lazy(() =>
  import("./access-error").then(
    (m) => ({ default: m.AccessError }),
    () => ({ default: () => null }),
  ),
)

export const Access = ({ labelClassName }: { labelClassName?: string }) => {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = searchParams.get("error")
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
          if (error !== null) clearError()
          setOpen(true)
          loadAccessDialog().then(setDialog, () => {
            setOpen(false)
            toast.add({
              title: "Can't open this. Reload the page.",
              type: "error",
            })
          })
        }}
      >
        <span className={labelClassName}>Login</span>
      </Button>
      {error !== null && (
        <Suspense>
          <AccessError code={error} onDismiss={clearError} />
        </Suspense>
      )}
      {dialog && <dialog.AccessDialog open={open} onOpenChange={setOpen} triggerRef={triggerRef} />}
    </>
  )
}
