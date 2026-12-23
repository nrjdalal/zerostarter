"use client"

import { features } from "@packages/config/site"
import { useForm } from "@tanstack/react-form"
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
import { authClient } from "@/lib/auth/client"
import { z } from "@/lib/zod"

export const DeleteAccountDialog = ({
  email,
  open,
  setOpen,
  userId,
}: {
  email: string
  open: boolean
  setOpen: (open: boolean) => void
  userId: string
}) => {
  const [error, setError] = useState("")
  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async () => {
      setError("")
      const result = await authClient.deleteUser().catch(() => null)
      if (!result || result.error) {
        setError(result?.error.message || "Failed to delete your account. Please try again.")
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

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next || form.state.isSubmitting) return
        form.reset()
        setError("")
      }}
    >
      <DialogContent render={<Form form={form} />}>
        <DialogHeader>
          <DialogTitle>Delete account</DialogTitle>
          <DialogDescription>
            Your name, your sign-ins and your devices are deleted
            {features.organizations && ", with every organization that has no other member"}. The
            activity log keeps your email address. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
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
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
          <SubmitButton form={form} variant="destructive">
            Delete account
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
