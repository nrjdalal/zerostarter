"use client"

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
    .check(
      z.trim(),
      z.minLength(1, "Enter your name."),
      z.maxLength(64, "Use 64 characters or fewer."),
    ),
})

export const NameForm = ({ name }: { name: string }) => {
  const router = useRouter()
  const form = useForm({
    defaultValues: { name },
    onSubmit: async ({ value }) => {
      const { error } = await authClient
        .updateUser(formSchema.parse(value))
        .catch((error) => ({ error }))
      if (error) throw new UserError(errorText(error, "Your name was not saved. Try again."))
      toast.add({ title: "Name updated", type: "success" })
      // WHY: the sidebar's name comes from the layout's server read, which a refresh runs again.
      router.refresh()
    },
    validators: { onSubmit: formSchema },
  })

  return (
    <Form form={form} className="flex flex-col items-start gap-4">
      <form.Field name="name">
        {(field) => <TextField field={field} autoComplete="name" label="Name" />}
      </form.Field>
      <SubmitButton form={form}>Save</SubmitButton>
    </Form>
  )
}
