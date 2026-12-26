"use client"

import { features } from "@packages/config/site"
import { useForm, useSelector } from "@tanstack/react-form"
import { useState } from "react"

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
import { authClient } from "@/lib/auth/client"
import { errorText } from "@/lib/error-text"
import { z } from "@/lib/zod"

const SIGN_IN_AGAIN = "Sign in again to delete your account."

// WHY: the codes packages/auth/src/delete-user.ts refuses with, whose sentences are ours to show.
const OURS = ["DELETE_REFUSED", "ONLY_ORGANIZATION_OWNER"]

export const DeleteAccountDialog = ({
  email,
  open,
  setOpen,
  signInAgain,
  userId,
}: {
  email: string
  open: boolean
  setOpen: (open: boolean) => void
  signInAgain: boolean
  userId: string
}) => {
  const [error, setError] = useState(signInAgain ? SIGN_IN_AGAIN : "")
  const [onlyOwner, setOnlyOwner] = useState(false)
  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async () => {
      setError("")
      const { error } = await authClient.deleteUser().catch((error) => ({ error }))
      if (error) {
        const { code, message } = error
        setOnlyOwner(code === "ONLY_ORGANIZATION_OWNER")
        setError(
          code === "SESSION_NOT_FRESH" || code === "UNAUTHORIZED"
            ? SIGN_IN_AGAIN
            : OURS.includes(code)
              ? message
              : errorText(error, "Your account was not deleted. Try again."),
        )
        return
      }
      // WHY: named here, since an import from the sidebar's file copies code into every page.
      document.cookie = `last-active-org_${userId}=; path=/; max-age=0; SameSite=Lax`
      window.location.assign("/")
      // WHY: the button stays busy until the home page takes over, since a second press would show an error for an account that is gone.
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

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // WHY: a delete on its way cannot be called back, so nothing closes the dialog until it ends.
        if (isSubmitting) return
        setOpen(next)
        if (next) return
        form.reset()
        if (error !== SIGN_IN_AGAIN) setError("")
      }}
    >
      <DialogContent render={<Form form={form} />} showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>Delete account</DialogTitle>
          <DialogDescription>
            Your name, sign-ins and devices are deleted
            {features.organizations &&
              ", and so is each organization where you are the only member"}
            . The activity log keeps your email address. This cannot be undone.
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
            <AlertDescription className="line-clamp-2 wrap-anywhere">{error}</AlertDescription>
            {onlyOwner && (
              <AlertDescription>
                An organization needs an owner. Ask the people who run this site to pass it on.
              </AlertDescription>
            )}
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
                if (data) return window.location.assign("/")
                toast.add({
                  title: errorText(error, "You are still signed in. Try again."),
                  type: "error",
                })
              }}
            >
              Sign in again
            </Button>
          ) : (
            <SubmitButton form={form} variant="destructive">
              Delete account
            </SubmitButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
