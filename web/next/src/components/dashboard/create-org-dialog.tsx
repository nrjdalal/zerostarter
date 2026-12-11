"use client"

import { MAX_ORG_NAME_LENGTH, MIN_ORG_NAME_LENGTH } from "@packages/config/limits"
import { useForm } from "@tanstack/react-form"

import { FormDialog } from "@/components/common/form-dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { capLength, floorLength, formValidators } from "@/lib/forms"
import { slugify } from "@/lib/utils"
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z.string().check(floorLength(MIN_ORG_NAME_LENGTH), capLength(MAX_ORG_NAME_LENGTH)),
})

const CreateOrgDialog = ({
  onCreated,
  open,
  setOpen,
  setOrgTransitioning,
}: {
  onCreated: (organizationId: string) => void
  open: boolean
  setOpen: (open: boolean) => void
  setOrgTransitioning: (transitioning: boolean) => void
}) => {
  const form = useForm({
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      setOrgTransitioning(true)
      try {
        const name = value.name.trim()
        const result = await authClient.organization.create({ name, slug: slugify(name, 4) })
        if (result.error) throw new Error(result.error.message || "Failed to create organization")
        await authClient.organization.setActive({ organizationId: result.data.id })
        onCreated(result.data.id)
        setOpen(false)
        toast.add({ title: "Organization created!", type: "success" })
      } finally {
        setOrgTransitioning(false)
      }
    },
    validators: formValidators(formSchema),
  })

  return (
    <FormDialog
      form={form}
      open={open}
      onOpenChange={setOpen}
      title="Create organization"
      description="Create a new organization to collaborate with others."
      submit="Create organization"
    >
      <form.Field name="name">
        {(field) => {
          const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
          return (
            <Field data-invalid={isInvalid}>
              <FieldLabel htmlFor={field.name}>Name</FieldLabel>
              <Input
                id={field.name}
                name={field.name}
                autoComplete="organization"
                placeholder="Acme Inc."
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
                aria-invalid={isInvalid}
              />
              {isInvalid && <FieldError errors={field.state.meta.errors} />}
            </Field>
          )
        }}
      </form.Field>
    </FormDialog>
  )
}

export default CreateOrgDialog
