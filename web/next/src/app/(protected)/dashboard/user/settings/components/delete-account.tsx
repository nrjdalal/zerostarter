"use client"

import { useForesight } from "@foresightjs/react"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { use, useEffect, useRef, useState, useTransition } from "react"

import { LocalTime } from "@/components/common/local-time"
import { PendingDeletionContext } from "@/components/dashboard/pending-deletion"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import type { ApiError } from "@/lib/api/client"
import { openLazy } from "@/lib/open-lazy"

const loadDeleteAccountDialog = () =>
  import("@/app/(protected)/dashboard/user/settings/components/delete-account-dialog")

// WHY: the codes whose sentences say more than that the request was not cancelled.
const OURS = ["DELETE_REFUSED", "TOO_MANY_REQUESTS"]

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
  const note = useRef<HTMLParagraphElement>(null)
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  // WHY: a move between pages keeps the layout as it was, so after a request or a keep in another tab the side menu is old until the page is read again.
  const isMenuOld = use(PendingDeletionContext) !== !!deleteAt
  useEffect(() => {
    if (isMenuOld) router.refresh()
  }, [isMenuOld, router])
  const { elementRef } = useForesight<HTMLButtonElement>({
    name: "delete-account",
    callback: loadDeleteAccountDialog,
  })
  const keep = useMutation<void, ApiError>({
    mutationFn: async () => {
      const { error } = await unwrap(apiClient.deletions.$delete())
      if (error) throw error
    },
    // WHY: with no connection the default mode holds the write and says nothing, so it runs and fails at once instead.
    networkMode: "always",
    onError: ({ code, message }) => {
      // WHY: a closed account is signed out, and the page's own gate says so.
      if (code === "UNAUTHORIZED") return router.refresh()
      toast.add({
        title: OURS.includes(code) ? message : "Your request was not cancelled. Try again.",
        type: "error",
      })
    },
    onSuccess: () => startRefresh(() => router.refresh()),
  })

  return (
    <section aria-labelledby="delete-account" className="flex flex-col items-start gap-2">
      <h2 id="delete-account" className="text-sm font-medium">
        Delete account
      </h2>
      {/* WHY: on a narrower phone the first sentence takes two lines, so the shorter one keeps their height and the button stays in place. */}
      <p
        ref={note}
        className="text-sm text-muted-foreground outline-none max-[25.125rem]:min-h-10"
        tabIndex={-1}
      >
        {deleteAt ? (
          <>
            Your account goes on <LocalTime value={deleteAt} />.
          </>
        ) : (
          "Delete your account and its data. This cannot be undone."
        )}
      </p>
      <Button
        ref={elementRef}
        variant={deleteAt ? "outline" : "destructive"}
        className="w-40"
        disabled={keep.isPending || refreshing}
        focusableWhenDisabled
        onClick={() =>
          deleteAt ? keep.mutate() : openLazy(loadDeleteAccountDialog, setDialog, setOpen)
        }
      >
        {deleteAt ? "Keep my account" : "Request deletion"}
      </Button>
      {dialog && !deleteAt && (
        <dialog.DeleteAccountDialog {...props} note={note} open={open} setOpen={setOpen} />
      )}
    </section>
  )
}
