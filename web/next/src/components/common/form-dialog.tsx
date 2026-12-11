"use client"

import { useStore } from "@tanstack/react-form"
import { useState } from "react"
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
  const [error, setError] = useState<string | null>(null)

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next) return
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
              setError(null)
              setError(await submitError(form))
            }}
          />
        }
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <FieldSet disabled={pending}>
          <FieldGroup>{children}</FieldGroup>
        </FieldSet>
        {error && <FieldError>{error}</FieldError>}
        <DialogFooter>
          <DialogClose disabled={pending} render={<Button variant="outline" type="button" />}>
            Cancel
          </DialogClose>
          <Button type="submit" disabled={pending}>
            {pending && <Spinner />}
            {submit}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
