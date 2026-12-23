"use client"

import { revalidateLogic } from "@tanstack/react-form"
import { useRouter } from "next/navigation"

import { TextField } from "@/components/form/text-field"
import { FieldGroup } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { useAppForm } from "@/hooks/use-app-form"
import { authClient } from "@/lib/auth/client"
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
  const form = useAppForm({
    defaultValues: { name },
    onSubmit: async ({ value }) => {
      const result = await authClient.updateUser(formSchema.parse(value)).catch(() => null)
      if (!result || result.error) {
        toast.add({ title: "Failed to update your name. Please try again.", type: "error" })
        return
      }
      toast.add({ title: "Name updated", type: "success" })
      // WHY: the sidebar's name comes from the layout's server read, which a refresh runs again.
      router.refresh()
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col items-start gap-4">
        <FieldGroup>
          <form.AppField name="name">
            {() => <TextField autoComplete="name" label="Name" />}
          </form.AppField>
        </FieldGroup>
        <form.SubmitButton>Save</form.SubmitButton>
      </form.Form>
    </form.AppForm>
  )
}
