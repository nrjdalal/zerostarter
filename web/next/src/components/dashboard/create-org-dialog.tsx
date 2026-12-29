"use client"

import { useForm } from "@tanstack/react-form"

import { Form, SubmitButton } from "@/components/form/form"
import { TextField } from "@/components/form/text-field"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import type { Org } from "@/lib/auth/org-name"
import { errorText, UserError } from "@/lib/error-text"
import { slugify } from "@/lib/utils"
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z.string().check(z.trim(), z.minLength(2), z.maxLength(32)),
})

export const CreateOrgDialog = ({
  onCreated,
  open,
  setOpen,
  setOrgTransitioning,
}: {
  onCreated: (organization: Org) => Promise<unknown>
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
        const slug = slugify(name, 4)
        const result = await authClient.organization
          .create({ name, slug })
          .catch((error) => ({ data: null, error }))
        if (result.error) {
          throw new UserError(errorText(result.error, "Organization not created. Try again."))
        }

        if (result.data) {
          const switched = await authClient.organization
            .setActive({ organizationId: result.data.id })
            .catch((error) => ({ data: null, error }))
          setOpen(false)
          form.reset()
          if (!switched.data) {
            // oxlint-disable-next-line no-console
            console.error(switched.error)
            toast.add({
              title: "Your organization is ready. Reload to open it.",
              type: "error",
            })
            return
          }
          toast.add({ title: "Organization created!", type: "success" })
          await onCreated(result.data)
        }
      } finally {
        setOrgTransitioning(false)
      }
    },
    validators: { onSubmit: formSchema },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next && !form.state.isSubmitting) form.reset()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create organization</DialogTitle>
          <DialogDescription>
            Create a new organization to collaborate with others.
          </DialogDescription>
        </DialogHeader>
        <Form form={form} id="create-org" className="space-y-4">
          <form.Field name="name">
            {(field) => (
              <TextField
                field={field}
                className="focus:placeholder:opacity-0"
                label="Name"
                placeholder="Acme Inc."
              />
            )}
          </form.Field>
          <SubmitButton form={form} variant="secondary" className="w-full">
            Create organization
          </SubmitButton>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
