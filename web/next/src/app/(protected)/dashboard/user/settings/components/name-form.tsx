"use client"

import { MAX_ACCOUNT_NAME } from "@packages/config/limits"
import { useForm } from "@tanstack/react-form"
import { useRouter } from "next/navigation"

import { Form, SubmitButton } from "@/components/form/form"
import { TextField } from "@/components/form/text-field"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { errorText, UserError } from "@/lib/error-text"
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, "Enter your name."), z.maxLength(MAX_ACCOUNT_NAME)),
})

export const NameForm = ({
  label = "Name",
  name,
  submit = "Save",
}: {
  label?: string
  name: string
  submit?: string
}) => {
  const router = useRouter()
  const form = useForm({
    defaultValues: { name },
    onSubmit: async ({ value }) => {
      const { error } = await authClient
        .updateUser(formSchema.parse(value))
        .catch((error) => ({ error }))
      if (error) throw new UserError(errorText(error, "Your name was not saved. Try again."))
      if (name) toast.add({ title: "Name updated", type: "success" })
      // WHY: the layout's server read holds the name, which a refresh runs again.
      router.refresh()
    },
    validators: { onSubmit: formSchema },
  })

  return (
    <Form form={form} className="flex flex-col items-start gap-4">
      <form.Field name="name">
        {(field) => (
          <TextField field={field} autoComplete="name" className="ph-no-capture" label={label} />
        )}
      </form.Field>
      <SubmitButton form={form}>{submit}</SubmitButton>
    </Form>
  )
}
