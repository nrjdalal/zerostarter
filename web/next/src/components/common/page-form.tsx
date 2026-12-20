"use client"

import { useStore } from "@tanstack/react-form"
import { useDeferredValue, useState } from "react"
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
  // WHY: a refused submit reads as submitting while it validates, and disabling the fields then drops focus from the one being typed in; the deferred value skips that moment.
  const sending = useDeferredValue(pending)
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      noValidate
      className="relative flex w-full flex-col gap-2"
      onChange={() => setError(null)}
      onSubmit={async (event) => {
        event.preventDefault()
        setError(null)
        setError(await submitError(form))
      }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <FieldSet disabled={sending} className="contents">
          {children}
        </FieldSet>
        <Button
          type="submit"
          size="lg"
          className="h-12 px-6 text-base"
          disabled={pending}
          focusableWhenDisabled
        >
          {pending && <Spinner />}
          {submit}
        </Button>
      </div>
      {error && (
        <FieldError className="sm:absolute sm:top-full sm:left-0 sm:mt-1">{error}</FieldError>
      )}
    </form>
  )
}
