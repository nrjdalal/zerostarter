"use client"

import { useForesight } from "@foresightjs/react"
import { DELETE_ACCOUNT_WAIT } from "@packages/config/limits"
import { useState } from "react"

import { KeepAccount } from "@/components/dashboard/keep-account"
import { Button } from "@/components/ui/button"
import { openLazy } from "@/lib/open-lazy"

const loadDeleteAccountDialog = () =>
  import("@/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

const hours = new Intl.NumberFormat("en", { style: "unit", unit: "hour", unitDisplay: "long" })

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
  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "delete-account",
    callback: loadDeleteAccountDialog,
  })

  return (
    <section aria-labelledby="delete-account" className="flex flex-col items-start gap-2">
      <h2 id="delete-account" className="text-sm font-medium">
        Delete account
      </h2>
      {deleteAt ? (
        <KeepAccount deleteAt={deleteAt} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Your account goes {hours.format(DELETE_ACCOUNT_WAIT / (60 * 60 * 1000))} after you ask.
            Until then you can keep it.
          </p>
          <Button
            ref={elementRef}
            variant="destructive"
            onClick={() => openLazy(loadDeleteAccountDialog, setDialog, setOpen)}
          >
            Request deletion
          </Button>
          {dialog && <dialog.DeleteAccountDialog {...props} open={open} setOpen={setOpen} />}
        </>
      )}
    </section>
  )
}
