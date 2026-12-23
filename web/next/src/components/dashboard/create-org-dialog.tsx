"use client"

import { revalidateLogic } from "@tanstack/react-form"

import { TextField } from "@/components/form/text-field"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FieldGroup } from "@/components/ui/field"
import { toast } from "@/components/ui/toast"
import { useAppForm } from "@/hooks/use-app-form"
import { authClient } from "@/lib/auth/client"
import { slugify } from "@/lib/utils"
import { z } from "@/lib/zod"

const formSchema = z.object({
  name: z.string().check(z.minLength(2), z.maxLength(32)),
})

export const CreateOrgDialog = ({
  onCreated,
  open,
  setOpen,
  setOrgTransitioning,
}: {
  onCreated: (organizationId: string) => Promise<unknown>
  open: boolean
  setOpen: (open: boolean) => void
  setOrgTransitioning: (transitioning: boolean) => void
}) => {
  const form = useAppForm({
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      setOrgTransitioning(true)
      try {
        const name = value.name.trim()
        const slug = slugify(name, 4)
        const result = await authClient.organization.create({ name, slug }).catch(() => null)

        if (!result || result.error) {
          toast.add({
            title: result?.error.message || "Failed to create organization",
            type: "error",
          })
          return
        }

        if (result.data) {
          const switched = await authClient.organization
            .setActive({ organizationId: result.data.id })
            .catch(() => null)
          setOpen(false)
          form.reset()
          if (!switched?.data) {
            toast.add({
              title:
                "Organization created, but switching to it failed. Reload the page, then select it in the sidebar.",
              type: "error",
            })
            return
          }
          toast.add({ title: "Organization created!", type: "success" })
          await onCreated(result.data.id)
        }
      } finally {
        setOrgTransitioning(false)
      }
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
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
        <form.AppForm>
          <form.Form id="create-org" className="space-y-4">
            <FieldGroup>
              <form.AppField name="name">
                {() => (
                  <TextField
                    className="focus:placeholder:opacity-0"
                    label="Name"
                    placeholder="Acme Inc."
                  />
                )}
              </form.AppField>
            </FieldGroup>
            <form.SubmitButton variant="secondary" className="w-full">
              Create organization
            </form.SubmitButton>
          </form.Form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  )
}
