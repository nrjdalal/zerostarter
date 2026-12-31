"use client"

import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"

import { LocalTime } from "@/components/common/local-time"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import type { ApiError } from "@/lib/api/client"

// WHY: the codes whose sentences say more than that the request was not cancelled.
const OURS = ["DELETE_REFUSED", "TOO_MANY_REQUESTS"]

export const KeepAccount = ({ deleteAt }: { deleteAt: Date | string }) => {
  const router = useRouter()
  const keep = useMutation<void, ApiError, HTMLButtonElement>({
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
    onSuccess: (_, button) => {
      // WHY: the pressed button is about to go, and the focus with it.
      if (document.activeElement === button) button.closest("main")?.focus({ preventScroll: true })
      router.refresh()
    },
  })

  return (
    <div id="keep-account" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm">
        Your account goes on <LocalTime value={deleteAt} />.
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={keep.isPending || keep.isSuccess}
        focusableWhenDisabled
        onClick={(event) => keep.mutate(event.currentTarget)}
      >
        Keep my account
      </Button>
    </div>
  )
}
