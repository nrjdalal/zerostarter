"use client"

import { useForesight } from "@foresightjs/react"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { openLazy } from "@/lib/open-lazy"

const loadDeleteAccountDialog = () =>
  import("@/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

export const DeleteAccount = ({
  deleteAt,
  ...props
}: {
  deleteAt?: Date | string | null
  email: string
  signInAgain: boolean
}) => {
  const [dialog, setDialog] = useState<Awaited<ReturnType<typeof loadDeleteAccountDialog>>>()
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const requested = !!deleteAt
  // WHY: a move between pages keeps the layout as it was, so after a request or a keep in another tab the line above and this section differ until the page is read again.
  useEffect(() => {
    if (requested !== !!document.getElementById("keep-account")) router.refresh()
  }, [requested, router])
  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "delete-account",
    callback: loadDeleteAccountDialog,
  })

  return (
    <section aria-labelledby="delete-account" className="flex flex-col items-start gap-2">
      <h2 id="delete-account" className="text-sm font-medium">
        Delete account
      </h2>
      <p className="text-sm text-muted-foreground">
        Delete your account and its data. This cannot be undone.
      </p>
      <Button
        ref={elementRef}
        variant="destructive"
        className="w-40"
        disabled={requested}
        focusableWhenDisabled
        onClick={() => openLazy(loadDeleteAccountDialog, setDialog, setOpen)}
      >
        {requested ? "Deletion requested" : "Request deletion"}
      </Button>
      {dialog && !requested && (
        <dialog.DeleteAccountDialog {...props} open={open} setOpen={setOpen} />
      )}
    </section>
  )
}
