"use client"

import { DELETE_ACCOUNT_WAIT } from "@packages/config/limits"
import { features } from "@packages/config/site"
import { SIGN_IN_AGAIN } from "@packages/shared/errors"
import { useForm, useSelector } from "@tanstack/react-form"
import { useRouter } from "next/navigation"
import { startTransition, useEffect, useState } from "react"
import type { RefObject } from "react"

import { Form, SubmitButton } from "@/components/form/form"
import { TextField } from "@/components/form/text-field"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { apiClient, unwrap } from "@/lib/api/client"
import { authClient } from "@/lib/auth/client"
import { leaveSignedOut } from "@/lib/auth/org-name"
import { errorText, STILL_SIGNED_IN } from "@/lib/error-text"
import { dayAndTime } from "@/lib/time"
import { z } from "@/lib/zod"

// WHY: the codes whose sentences say more than that the request was not sent.
const OURS = ["DELETE_REFUSED", "ONLY_ORGANIZATION_OWNER", "TOO_MANY_REQUESTS"]

// WHY: the dialog builds this anew each time it opens, so the time is counted from then.
const GoesOn = () => {
  const [at] = useState(() => dayAndTime(new Date(Date.now() + DELETE_ACCOUNT_WAIT)))
  return <span className="whitespace-nowrap">{at}</span>
}

export const DeleteAccountDialog = ({
  email,
  note,
  open,
  setOpen,
  signInAgain,
}: {
  email: string
  note: RefObject<HTMLElement | null>
  open: boolean
  setOpen: (open: boolean) => void
  signInAgain: boolean
}) => {
  const router = useRouter()
  const [error, setError] = useState(signInAgain ? SIGN_IN_AGAIN : "")
  const [onlyOwner, setOnlyOwner] = useState(false)
  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value }) => {
      setError("")
      const { error } = await unwrap(apiClient.deletions.$post({ json: value }))
      if (error) {
        const { code, message } = error
        if (code === "EMAIL_MISMATCH") {
          location.reload()
          // WHY: the button stays busy until the page is gone.
          return new Promise(() => {})
        }
        setOnlyOwner(code === "ONLY_ORGANIZATION_OWNER")
        setError(
          code === "SESSION_NOT_FRESH" || code === "UNAUTHORIZED"
            ? SIGN_IN_AGAIN
            : OURS.includes(code)
              ? message
              : "Your request was not sent. Try again.",
        )
        return
      }
      startTransition(() => {
        router.refresh()
        setOpen(false)
      })
      // WHY: the button stays busy until the page comes back with the time and takes this dialog away.
      await new Promise(() => {})
    },
    validators: {
      onSubmit: z.object({
        email: z
          .string()
          .check(
            z.refine(
              (typed) => typed.trim().toLowerCase() === email.toLowerCase(),
              "Type your email address as it is shown.",
            ),
          ),
      }),
    },
  })
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting)
  // WHY: a keep in another tab, before the page comes back, leaves this dialog here with its button still busy.
  useEffect(() => {
    if (!open) form.reset()
  }, [form, open])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // WHY: a request on its way has no way back here, so nothing closes the dialog until it ends.
        if (isSubmitting) return
        setOpen(next)
        if (error !== SIGN_IN_AGAIN) setError("")
      }}
    >
      <DialogContent
        // WHY: after a request the pressed button says Keep my account, and a second Enter there would cancel it.
        finalFocus={() => (form.state.isSubmitting ? note.current : true)}
        render={<Form form={form} />}
        showCloseButton={!isSubmitting}
      >
        <DialogHeader>
          <DialogTitle>Delete account</DialogTitle>
          <DialogDescription>
            It goes on <GoesOn />, with your name, sign-ins
            {features.organizations
              ? ", devices and each organization where you are the only member"
              : " and devices"}
            . After that it can't be undone. The activity log keeps your email address.
          </DialogDescription>
        </DialogHeader>
        {error !== SIGN_IN_AGAIN && (
          <form.Field name="email">
            {(field) => (
              <TextField
                field={field}
                autoComplete="off"
                label={<span className="break-all">Type {email} to confirm</span>}
                type="email"
              />
            )}
          </form.Field>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription className="wrap-anywhere">{error}</AlertDescription>
            {onlyOwner && <AlertDescription>Ask the site's team to pass it on.</AlertDescription>}
          </Alert>
        )}
        <DialogFooter>
          <DialogClose disabled={isSubmitting} render={<Button variant="outline" type="button" />}>
            Cancel
          </DialogClose>
          {error === SIGN_IN_AGAIN ? (
            <Button
              type="button"
              onClick={async () => {
                const { data, error } = await authClient
                  .signOut()
                  .catch((error) => ({ data: null, error }))
                if (data) return leaveSignedOut()
                toast.add({
                  title: errorText(error, STILL_SIGNED_IN),
                  type: "error",
                })
              }}
            >
              Sign in again
            </Button>
          ) : (
            <SubmitButton form={form} variant="destructive" className="sm:w-40">
              Request deletion
            </SubmitButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
