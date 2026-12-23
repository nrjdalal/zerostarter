"use client"

import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { toastError } from "@/lib/toast-error"
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z
    .string()
    .check(
      z.trim(),
      z.minLength(1, "Enter your name."),
      z.maxLength(64, "Use 64 characters or fewer."),
    ),
})

export const NameForm = ({ name }: { name: string }) => {
  const router = useRouter()
  const save = useMutation({
    mutationFn: async (value: string) => {
      const { error } = await authClient.updateUser({ name: value })
      if (error) throw new Error(error.message)
    },
    // WHY: with no connection the default mode holds the write and says nothing, so it runs and fails at once instead.
    networkMode: "always",
    onError: () => toastError(undefined, "Failed to update your name. Please try again."),
    onSuccess: () => {
      toast.add({ title: "Name updated", type: "success" })
      // WHY: the sidebar's name comes from the layout's server read, which a refresh runs again.
      router.refresh()
    },
  })

  const form = useForm({
    defaultValues: { name },
    onSubmit: ({ value }) => save.mutate(value.name.trim()),
    validators: { onChange: formSchema, onSubmit: formSchema },
  })

  return (
    <form
      className="flex flex-col items-start gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        form.handleSubmit()
      }}
    >
      <FieldGroup>
        <form.Field name="name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  autoComplete="name"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                  aria-invalid={isInvalid}
                  disabled={save.isPending}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            )
          }}
        </form.Field>
      </FieldGroup>
      <Button type="submit" disabled={save.isPending} focusableWhenDisabled>
        {save.isPending && <Spinner />}
        Save
      </Button>
    </form>
  )
}
