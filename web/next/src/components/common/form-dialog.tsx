"use client"

import { useStore } from "@tanstack/react-form"
import { useDeferredValue, useRef, useState } from "react"
import type { ReactNode } from "react"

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
import { FieldError, FieldGroup, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { submitError } from "@/lib/forms"
import type { SubmitForm } from "@/lib/forms"

export const FormDialog = ({
  children,
  description,
  form,
  onOpenChange,
  open,
  submit,
  title,
}: {
  children: ReactNode
  description: ReactNode
  form: SubmitForm
  onOpenChange: (open: boolean) => void
  open: boolean
  submit: string
  title: string
}) => {
  const pending = useStore(form.store, (state) => state.isSubmitting)
  // WHY: a refused submit reads as submitting while it validates, and disabling the fields then drops focus from the one being typed in; the deferred value skips that moment.
  const sending = useDeferredValue(pending)
  const [error, setError] = useState<string | null>(null)
  // WHY: a request that ends after the dialog closed belongs to that opening, so its error stays out of the next one.
  const opening = useRef(0)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // WHY: closing resets the form, which clears isSubmitting, so a dialog reopened while its request runs would send again; the X, Escape and an outside click wait as Cancel does.
        if (next || !pending) onOpenChange(next)
      }}
      onOpenChangeComplete={(next) => {
        if (next) return
        opening.current += 1
        form.reset()
        setError(null)
      }}
    >
      <DialogContent
        render={
          <form
            noValidate
            onSubmit={async (event) => {
              event.preventDefault()
              const at = opening.current
              setError(null)
              const failed = await submitError(form)
              if (at === opening.current) setError(failed)
            }}
          />
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <FieldSet disabled={sending}>
          <FieldGroup>{children}</FieldGroup>
        </FieldSet>
        {error && <FieldError>{error}</FieldError>}
        <DialogFooter>
          <DialogClose disabled={pending} render={<Button variant="outline" type="button" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={pending} focusableWhenDisabled>
            {pending && <Spinner />}
            {submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
