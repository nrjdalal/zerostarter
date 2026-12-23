"use client"

import { useForesight } from "@foresightjs/react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"

const loadDeleteAccountDialog = () =>
  import("@/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

export const DeleteAccount = ({ email, userId }: { email: string; userId: string }) => {
  const [dialog, setDialog] = useState<Awaited<ReturnType<typeof loadDeleteAccountDialog>>>()
  const [open, setOpen] = useState(false)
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
        Delete your account and everything only you have. This cannot be undone.
      </p>
      <Button
        ref={elementRef}
        variant="destructive"
        onClick={() => {
          setOpen(true)
          loadDeleteAccountDialog().then(setDialog, () => {
            setOpen(false)
            toast.add({
              title: "Failed to load. Please try again, or reload the page.",
              type: "error",
            })
          })
        }}
      >
        Delete account
      </Button>
      {dialog && (
        <dialog.DeleteAccountDialog email={email} open={open} setOpen={setOpen} userId={userId} />
      )}
    </section>
  )
}
