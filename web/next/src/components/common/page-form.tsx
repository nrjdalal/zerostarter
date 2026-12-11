"use client"

import { useStore } from "@tanstack/react-form"
import { useState } from "react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { FieldError, FieldSet } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { submitError } from "@/lib/forms"
import type { SubmitForm } from "@/lib/forms"

export const PageForm = ({
  children,
  form,
  submit,
}: {
  children: ReactNode
  form: SubmitForm
  submit: string
}) => {
  const pending = useStore(form.store, (state) => state.isSubmitting)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      noValidate
      className="flex w-full flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault()
        setError(null)
        setError(await submitError(form))
      }}
    >
      <FieldSet disabled={pending} className="gap-2 sm:flex-row sm:items-start">
        {children}
        <Button type="submit" size="lg" className="h-12 px-6 text-base">
          {pending && <Spinner />}
          {submit}
        </Button>
      </FieldSet>
      {error && <FieldError>{error}</FieldError>}
    </form>
  )
}
